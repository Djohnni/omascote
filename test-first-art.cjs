// Run with Playwright installed. Every account and fulfillment request is mocked.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const bundle = fs.readFileSync(path.join(__dirname, 'atendimento/assets/index-BYWG3Byi.js'), 'utf8');
const initialState = new Function(`return (${bundle.match(/sc=(\(\)=>\(\{version:1,.*?\}\)),cc=/s)[1]})()`)();
const mime = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.mp3':'audio/mpeg'};
const server = http.createServer((request, response) => {
  const url = new URL(request.url, 'http://localhost');
  const file = path.resolve(__dirname, '.' + decodeURIComponent(url.pathname));
  if (!file.startsWith(__dirname + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    return response.writeHead(404).end();
  }
  response.writeHead(200, {'Content-Type':mime[path.extname(file)] || 'application/octet-stream'});
  fs.createReadStream(file).pipe(response);
});
const activeBonus = {granted:true,active:true,limit:2,remaining:2};
const inactiveBonus = {granted:false,active:false,limit:0,remaining:0};

async function run() {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({channel:'chrome',headless:true});

  async function withPage({width, session, bonus, url = '/app.html'}, steps) {
    let state = structuredClone(initialState);
    let signedIn = false;
    const played = [], errors = [], orders = [];
    const context = await browser.newContext({
      viewport:{width,height:850}, reducedMotion:'reduce',
      ...(width < 600 ? {isMobile:true,hasTouch:true} : {})
    });
    try {
      await context.addInitScript(() => {
        const downloads = new WeakMap();
        const decoded = new WeakMap();
        const stopped = new WeakSet();
        const read = Response.prototype.arrayBuffer;
        const decode = AudioContext.prototype.decodeAudioData;
        const start = AudioBufferSourceNode.prototype.start;
        const stop = AudioBufferSourceNode.prototype.stop;
        window.firstArtPlayback = [];
        Response.prototype.arrayBuffer = async function () {
          const bytes = await read.call(this);
          const clip = this.url.match(/\/media\/primeira-arte\/([^/]+)\.mp3$/)?.[1];
          if (clip) downloads.set(bytes, clip);
          return bytes;
        };
        AudioContext.prototype.decodeAudioData = async function (bytes) {
          const audio = await decode.call(this, bytes);
          if (downloads.has(bytes)) decoded.set(audio, downloads.get(bytes));
          return audio;
        };
        AudioBufferSourceNode.prototype.start = function (...args) {
          const clip = decoded.get(this.buffer);
          if (clip) {
            window.firstArtPlayback.push(['start',clip,this.context.currentTime,this.buffer.duration]);
            this.addEventListener('ended', () => {
              window.firstArtPlayback.push([stopped.has(this) ? 'stopped' : 'ended',clip]);
            }, {once:true});
          }
          return start.apply(this,args);
        };
        AudioBufferSourceNode.prototype.stop = function (...args) {
          stopped.add(this);
          return stop.apply(this,args);
        };
      });
      if (session) await context.addInitScript(() => localStorage.setItem('omascote_token','existing-session'));
      const page = await context.newPage();
      page.on('pageerror', error => errors.push(error.message));
      page.on('response', response => {
        if (response.ok() && response.url().startsWith(origin + '/media/primeira-arte/')) {
          played.push(path.basename(new URL(response.url()).pathname));
        }
      });
      await context.route('**/*', async route => {
        const request = route.request(), target = new URL(request.url());
        if (target.href === 'https://accounts.google.com/gsi/client') {
          return route.fulfill({contentType:'text/javascript',body:`
            window.google = {accounts:{id:{
              initialize(configuration) { this.signIn = configuration.callback; },
              renderButton(container) {
                const button = document.createElement('button');
                button.type = 'button'; button.textContent = 'Continuar com Google';
                button.onclick = () => this.signIn({credential:'local-google-credential'});
                container.append(button);
              }
            }}};
          `});
        }
        if (target.pathname.includes('/atendimento-api/lab')) {
          const body = request.method() === 'POST' ? request.postDataJSON() : {};
          if (body.action === 'start_conversation') {
            state.conversationId = body.payload.id;
            state.chat = [{id:'welcome',role:'assistant',text:'Olá'}];
          }
          if (body.action === 'save_draft') state.draft = body.payload.draft;
          if (body.action === 'save_chat') state.chat = body.payload.chat;
          return route.fulfill({json:{ok:true,state}});
        }
        if (target.origin === 'https://api.omascote.com.br') {
          if (target.pathname === '/auth/google-config') return route.fulfill({json:{ok:true,client_id:'local-client'}});
          if (target.pathname === '/auth/google') {
            assert.equal(request.postDataJSON().id_token,'local-google-credential');
            signedIn = true;
            return route.fulfill({json:{ok:true,token:'google-session',nome_time:'Time local'}});
          }
          if (request.method() === 'POST' && /\/pedidos(?:\/|$)/.test(target.pathname)) orders.push(target.pathname);
          return route.fulfill({json:{ok:true,saldo:0,nome_time:'Time local',pedidos:[],avaliacoes:[],
            tester_image_bonus:signedIn ? activeBonus : bonus}});
        }
        return target.origin === origin ? route.continue() : route.abort();
      });
      await page.goto(origin + url,{waitUntil:'domcontentloaded'});
      const start = page.getByRole('button',{name:'Ajuda na primeira arte'});
      const picker = page.getByRole('dialog',{name:'Qual dessas artes você quer fazer?'});
      await steps({page,start,picker,played,signIn:() => signedIn});
      assert.deepEqual(errors,[]);
      assert.deepEqual(orders,[]);
    } finally {
      await context.close();
    }
  }

  try {
    await withPage({width:390}, async ({page,start,picker,played,signIn}) => {
      assert.equal(await page.locator('[data-vitrine-login]').innerText(),'Ganhe 2 artes grátis');
      const positions = await page.locator('.vitrineHeader').evaluate(header => {
        const orders = header.querySelector('[data-vitrine-orders]').getBoundingClientRect();
        const help = header.querySelector('#firstArtStart').getBoundingClientRect();
        const title = document.querySelector('.vitrineHero h1').getBoundingClientRect();
        return [orders.bottom,help.top,help.bottom,title.top];
      });
      assert.ok(positions[0] <= positions[1] && positions[2] < positions[3], `help belongs in the header gap: ${positions}`);
      await start.click();
      const login = page.locator('#authVisitanteModal');
      await login.getByRole('button',{name:/Ouvir instrução/}).waitFor();
      await page.waitForFunction(() => window.firstArtPlayback.some(([event,clip]) => event === 'start' && clip === 'login'));
      await login.getByRole('button',{name:'Continuar com Google'}).click();
      await picker.waitFor();
      assert.equal(signIn(),true);
      assert.deepEqual(await picker.locator('.firstArtProducts button').allTextContents(), [
        'Mascote do Time','Escudo 3D','Próximo Jogo','Resultado do Jogo',
        'Jogador + Escudo','Contratação ou Renovação','Escalação','Patrocinadores'
      ]);
      assert.equal(await picker.locator('img, video').count(),0);
      await page.waitForFunction(() => window.firstArtPlayback.some(([event,clip]) => event === 'start' && clip === 'choose-v2'));
      const mascotTarget = page.locator('#mascotVideoExamples [data-mascot-choice="image"][data-first-art-target]');
      await picker.getByRole('button',{name:'Mascote do Time',exact:true}).click();
      await mascotTarget.waitFor();
      assert.equal(await page.locator('#firstArtGuide p').innerText(),'Aqui estão as imagens e os vídeos do Mascote do Time.');
      await mascotTarget.click();
      const frame = page.frameLocator('#integratedChatFrame');
      const animal = frame.locator('.guided-mascot [data-field="mascot_animal"] input');
      await frame.locator('.guided-mascot [data-field="mascot_animal"] [data-first-art-target]').waitFor();
      assert.match(await page.locator('#firstArtGuide p').innerText(),/digite o nome do animal/);
      await page.waitForFunction(() => window.firstArtPlayback.some(([event,clip]) => event === 'ended' && clip === 'mascot-start'), null, {timeout:20000});
      const protectedClips = ['choose-v2','gallery-mascote_uniforme','mascot-start'];
      const playback = await page.evaluate(() => window.firstArtPlayback);
      const relevantClips = playback.filter(([,clip]) => protectedClips.includes(clip));
      const starts = relevantClips.filter(([event]) => event === 'start');
      assert.deepEqual(starts.map(([,clip]) => clip), protectedClips);
      assert.deepEqual(relevantClips.filter(([event]) => event !== 'start'),
        protectedClips.map(clip => ['ended',clip]));
      for (let index = 1; index < starts.length; index++) {
        const [,previous,startedAt,duration] = starts[index - 1];
        assert.ok(starts[index][2] >= startedAt + duration - 0.025, `${previous} terminou antes da próxima fala`);
      }
      await animal.fill('Lobo');
      await animal.press('Tab');
      await frame.locator('.guided-mascot [data-field="sport"] [data-first-art-target]').waitFor();
      await frame.getByRole('radio',{name:'Futebol',exact:true}).click();
      await frame.locator('.guided-mascot .guided-primary[data-first-art-target]').click();
      await frame.locator('.guided-mascot[data-step="2"] [data-field="team_crest"] [data-first-art-target]').waitFor();
      assert.match(await page.locator('#firstArtGuide p').innerText(),/envie o arquivo/);
      await page.waitForFunction(() => window.firstArtPlayback.some(([event,clip]) => event === 'ended' && clip === 'upload'));
      await start.waitFor();
      assert.ok(played.includes('login.mp3'));
    });
    await withPage({width:1440,session:true,bonus:{...activeBonus,remaining:0}}, async ({page,start,picker}) => {
      await start.click();
      await picker.waitFor();
      assert.equal(await page.locator('#authVisitanteModal').isVisible(),false);
      await picker.getByRole('button',{name:'Escudo 3D',exact:true}).click();
      await page.locator('#escudo3dExamples [data-delivery-choice="image"][data-first-art-target]').waitFor();
      assert.equal(await page.locator('#firstArtGuide p').innerText(),'Aqui estão as imagens e os vídeos do Escudo 3D.');
      await page.getByRole('button',{name:'Fechar a instrução'}).click();
      assert.equal(await page.locator('[data-first-art-target]').count(),0);
    });
    await withPage({width:320,session:true,bonus:inactiveBonus}, async ({page,start,picker}) => {
      await start.click();
      await page.locator('#authVisitanteModal').getByRole('button',{name:'Continuar com Google'}).waitFor();
      assert.equal(await picker.isVisible(),false);
      await page.locator('#authVisitanteModal .modalClose').click();
      await start.click();
      await page.locator('#authVisitanteModal').getByRole('button',{name:'Continuar com Google'}).waitFor();
    });
    await withPage({width:390,url:'/app.html?cadastro=google&primeira_arte=1'}, async ({page,picker}) => {
      await page.locator('#authVisitanteModal').getByRole('button',{name:'Continuar com Google'}).click();
      await picker.waitFor();
      assert.equal(new URL(page.url()).search,'');
    });
    console.log('PASS primeira arte: cabeçalho, narração, Gmail, lista, navegação, cota usada e retorno do navegador externo.');
  } finally {
    await browser.close();
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
