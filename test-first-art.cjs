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
const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=', 'base64');
const matchVariants = ['mascote enviado','foto do jogador','foto do time','somente escudos','mascote por descrição'];
const photoKinds = ['mask','person','team','bare','desc'];
const sampleRows = [
  ...matchVariants.flatMap((title,index) => [
    [`P${index + 1}`,'proximo_jogo',photoKinds[index],'Próximo Jogo · ' + title],
    [`R${index + 1}`,'resultado',photoKinds[index],'Resultado do Jogo · ' + title]
  ]),
  ['J1','jogador_escudo','ath','Jogador + Escudo'],
  ['E1','escalacao','team','Escalação · com foto do time'], ['E2','escalacao','bare','Escalação · sem foto do time'],
  ['C1','contratacao','hired','Contratação · CONTRATADO'], ['C2','contratacao','renew','Renovação · RENOVADO'],
  ['S1','patrocinador','one','Patrocinadores · uma marca'], ['S2','patrocinador','many','Patrocinadores · várias marcas']
];
const galleryCatalog = sampleRows.map(([code,product,kind,title]) => ({
  code,product,kind,title,options:[{id:code + '-test',title:'Modelo de teste',cents:1490}]
}));

async function run() {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({channel:'chrome',headless:true});

  async function withPage({width, session, bonus, useCatalog = false, url = '/app.html', userAgent}, steps) {
    let state = structuredClone(initialState);
    let signedIn = false;
    let uploadId = 0;
    const played = [], errors = [], orders = [];
    const context = await browser.newContext({
      viewport:{width,height:850}, reducedMotion:'reduce', userAgent,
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
        if (target.pathname.includes('/atendimento-api/files')) {
          const field = request.postDataBuffer().toString().match(/name="field"\r\n\r\n([^\r]+)/)?.[1];
          assert.ok(field);
          const id = 'file-' + ++uploadId;
          return route.fulfill({json:{ok:true,file:{id,field,name:field + '.png',type:'image/png',
            size:pixel.length,url:origin + '/__mock-image/' + id + '.png'}}});
        }
        if (target.pathname.startsWith('/__mock-image/')) return route.fulfill({contentType:'image/png',body:pixel});
        if (target.origin === 'https://api.omascote.com.br') {
          if (target.pathname === '/catalogo/futebol-videos') {
            return route.fulfill({json:{available:useCatalog,pilot:false,catalog:useCatalog ? galleryCatalog : []}});
          }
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
      await steps({page,start,picker,played,signIn:() => signedIn,getDraft:() => state.draft});
      assert.deepEqual(errors,[]);
      assert.deepEqual(orders,[]);
    } finally {
      await context.close();
    }
  }

  async function galleryAppearance(gallery) {
    const layout = await gallery.evaluate(section => {
      const grid = section.querySelector(':is(.mascotExamples__grid,.escudoExamples__grid)');
      const card = grid.querySelector('article');
      const preview = card.querySelector(':is(.mascotExamples__media,.escudoExamples__media)');
      const choose = card.querySelector(':is(.mascotExamples__choose,.escudoExamples__choose)');
      const play = grid.querySelector('.videoPreviewPlay');
      const properties = (node,names) => {
        const style = getComputedStyle(node);
        return names.map(name=>style[name]);
      };
      const everyCardInOrder = [...grid.querySelectorAll('article')].every(item => {
        const title = item.querySelector('h3').getBoundingClientRect();
        const price = item.querySelector('strong').getBoundingClientRect();
        const media = item.querySelector(':is(.mascotExamples__media,.escudoExamples__media)').getBoundingClientRect();
        const action = item.querySelector(':is(.mascotExamples__choose,.escudoExamples__choose)').getBoundingClientRect();
        return title.bottom <= price.top && price.bottom <= media.top && media.bottom <= action.top;
      });
      return {
        everyCardInOrder,
        shell:properties(section,['paddingTop','borderRadius','backgroundColor']),
        card:properties(card,['paddingTop','borderTopWidth','borderRadius','textAlign','backgroundColor']),
        preview:properties(preview,['width','height','maxWidth','aspectRatio','borderRadius']),
        choose:properties(choose,['backgroundColor','borderRadius','minHeight','fontSize','fontWeight']),
        title:properties(card.querySelector('h3'),['fontSize','minHeight']),
        price:properties(card.querySelector('strong'),['fontSize','fontWeight']),
        play:properties(play,['display','justifyContent','alignItems']),
        sourceLoaded:[...grid.querySelectorAll('video')].some(video => video.hasAttribute('src'))
      };
    });
    assert.equal(layout.everyCardInOrder,true,'title and price precede the preview and its action');
    assert.equal(layout.sourceLoaded,false,'gallery previews load videos only on request');
    assert.equal(layout.card[2],'18px');
    assert.equal(layout.preview[3],'9 / 16');
    assert.equal(layout.preview[4],'12px');
    assert.equal(layout.choose[2],'48px');
    return layout;
  }

  async function compareGalleryStyles(page) {
    const home = page.locator('#vitrineHome');
    const chat = page.locator('#integratedChatModal');
    await verifyHeader(page);
    await home.locator('[data-vitrine-product="mascote_uniforme"]').click();
    const mascot = page.locator('#mascotVideoExamples');
    await mascot.waitFor({state:'visible'});
    assert.equal(await chat.boundingBox(),null);
    const reference = await galleryAppearance(mascot);
    await mascot.locator('[data-mascot-close]').click();
    for (const product of ['proximo_jogo','escudo3d']) {
      await home.locator(`[data-vitrine-product="${product}"]`).click();
      const gallery = page.locator(product === 'proximo_jogo' ? '#futebolVideoExamples' : '#escudo3dExamples');
      await gallery.waitFor({state:'visible'});
      assert.equal(await chat.boundingBox(),null,`${product} leaves no space above the gallery for the chat frame`);
      assert.deepEqual(await galleryAppearance(gallery),reference,
        `${product} uses the Mascote gallery styling at ${page.viewportSize().width}px`);
      if (product === 'escudo3d') await gallery.locator('[data-close-examples]').click();
      await page.getByRole('button',{name:'O Mascote — início',exact:true}).click();
      await gallery.waitFor({state:'hidden'});
    }
    console.log(`PASS estilo das galerias em ${page.viewportSize().width}px`);
  }

  async function verifyProduct({page,start,picker,played,getDraft}, [product,name]) {
    await start.click();
    await picker.getByRole('button',{name,exact:true}).click();
    const guide = page.locator('#firstArtGuide');
    const info = guide.getByRole('status');
    const frame = page.frameLocator('#integratedChatFrame');
    const form = frame.locator(`[data-first-art-product="${product}"]`);
    const gallery = page.locator(product === 'mascote_uniforme' ? '#mascotVideoExamples' :
      product === 'escudo3d' ? '#escudo3dExamples' : '#futebolVideoExamples');
    const version = gallery.getByRole('combobox',{name:'Trocar versão'});
    await gallery.waitFor({state:'visible'});
    assert.equal(await page.locator('#integratedChatModal').boundingBox(),null);
    await galleryAppearance(gallery);
    await start.waitFor({state:'hidden'});
    if (product === 'proximo_jogo') {
      await version.waitFor({state:'visible'});
      assert.equal(await version.inputValue(),'P1');
      await info.filter({hasText:/Abaixo estão as imagens e os vídeos do Próximo Jogo/}).waitFor();
      const compact = await guide.evaluate(node => ({
        width:node.getBoundingClientRect().width,
        caption:getComputedStyle(node.querySelector('p')).clipPath,
        buttonNames:[...node.querySelectorAll('button')].map(button => button.getAttribute('aria-label'))
      }));
      assert.ok(compact.width < 110 && compact.caption !== 'none', JSON.stringify(compact));
      assert.deepEqual(compact.buttonNames,['Ouvir a instrução','Fechar a instrução']);
      const layout = await version.evaluate(control => {
        const image = control.closest('section').querySelector('.escudoExamples__media');
        const rect = control.getBoundingClientRect();
        return {height:rect.height, beforeImage:rect.bottom <= image.getBoundingClientRect().top,
          placement:rect.top >= 0 && rect.bottom <= innerHeight,scrollY};
      });
      assert.ok(layout.height >= 44 && layout.beforeImage && layout.placement, JSON.stringify(layout));
      await page.waitForFunction(() => window.firstArtPlayback.some(([event,clip]) => event === 'ended' && clip === 'gallery-proximo-jogo-v2'), null, {timeout:22000});
      assert.equal(await page.evaluate(() => window.firstArtPlayback.some(([,clip]) => clip === 'variant-mask' || clip === 'variant-mask-v2')),false);
      for (let index = 1; index < photoKinds.length; index++) {
        await version.selectOption('P' + (index + 1));
        const spokenVariant = index === 3 ? /somente com escudos/i : new RegExp(matchVariants[index],'i');
        await info.filter({hasText:spokenVariant}).waitFor({timeout:6500});
        await gallery.locator('.escudoExamples__poster').getAttribute('alt').then(alt => assert.ok(alt.includes(matchVariants[index])));
      }
      await version.selectOption('P1');
      await info.filter({hasText:'Próximo Jogo com mascote selecionado.'}).waitFor();
      await version.selectOption('P5');
      await page.waitForFunction(() => window.firstArtPlayback.some(([event,clip]) => event === 'start' && clip === 'variant-desc'), null, {timeout:15000});
    } else if (await version.count()) {
      const choices = await version.locator('option').allTextContents();
      assert.ok(choices.length > 1);
      await info.filter({hasText:/Trocar versão/}).waitFor();
      for (const choice of choices) {
        await version.selectOption({label:choice});
        await info.filter({hasText:choice}).waitFor();
        assert.equal(await gallery.locator('.escudoExamples__poster').getAttribute('alt'),choice);
      }
      await version.selectOption({label:choices[0]});
    } else {
      await info.filter({hasText:/Aqui estão as imagens e os vídeos/}).waitFor();
    }
    if (product === 'proximo_jogo') {
      const image = gallery.getByRole('button',{name:/Selecionar Próximo Jogo.*mascote por descrição/});
      await image.locator('img').tap();
    } else {
      await gallery.locator('[data-mascot-choice="image"], [data-delivery-choice="image"], [data-first-art-image-choice]').click();
    }
    await form.waitFor({state:'visible'});
    assert.equal(await page.locator('#integratedChatModal').isVisible(),true);
    if (product === 'proximo_jogo') assert.equal(await form.getAttribute('data-first-art-photo'),'Não tenho mascote');
    const stages = [];

    async function upload(field, ariaLabel) {
      const input = ariaLabel ? field.getByLabel(ariaLabel,{exact:true}) : field.locator('input[type="file"]').first();
      await input.setInputFiles({name:'arte-teste.png',mimeType:'image/png',buffer:pixel});
      await field.locator('img').first().waitFor({state:'visible'});
    }
    async function fillField(field,key) {
      if (key === 'sport') {
        await field.getByRole('radio',{name:'Futebol',exact:true}).click();
        return;
      }
      if (key === 'photo_mode') {
        if (product === 'resultado') await upload(field,'Adicionar foto: Mascote');
        return;
      }
      if (key.startsWith('__contract_')) return;
      const files = field.locator('input[type="file"]');
      if (await files.count()) {
        if (await field.getAttribute('data-first-art-required') === 'true' || ['team_crest','home_crest','away_crest','team_photo'].includes(key)) {
          await upload(field);
        }
        return;
      }
      const inputs = field.locator('input:not([type="radio"],[type="file"],[type="checkbox"],[hidden]),textarea');
      if (key === 'players' && product === 'contratacao') {
        await field.getByLabel('Nome',{exact:true}).fill('João');
        await field.getByLabel('Posição',{exact:true}).fill('Atacante');
        return;
      }
      if (key === 'matchup' || key === 'score') {
        const values = key === 'score' ? ['Clube A','2','1','Clube B'] : ['Clube A','Clube B'];
        if (await inputs.count() === 1) {
          await inputs.fill(key === 'score' ? 'Clube A 2 x 1 Clube B' : 'Clube A x Clube B');
        } else {
          const labels = await inputs.evaluateAll(elements => elements.map(input => input.getAttribute('aria-label')));
          for (let index = 0; index < labels.length; index++) {
            const label = labels[index] || '';
            const value = label.includes('Gols') ? (label.includes('Time A') ? '2' : '1') : (label.includes('Time A') ? 'Clube A' : label.includes('Time B') ? 'Clube B' : values[index]);
            await inputs.nth(index).fill(value);
          }
        }
        return;
      }
      if (await inputs.count()) {
        const values = {
          mascot_animal:'Lobo', mascot_description:'Lobo azul', match_datetime:'12/12 às 16h',
          competition:'Copa Local', venue:'Arena Local', title:'Patrocinadores do clube',
          headline:'Vamos juntos', scorers:'João | 2', section_title:'Copa Local',
          players:product === 'escalacao' ? 'João | Goleiro\nPedro | Atacante' : 'João'
        };
        if (values[key]) await inputs.first().fill(values[key]);
      }
    }

    for (let index = 0; index < 14; index++) {
      const stage = await form.getAttribute('data-stage-key');
      const fields = form.locator('.guided-field');
      const keys = await fields.evaluateAll(nodes => nodes.map(node => node.dataset.field));
      stages.push(stage + ' [' + keys.join(', ') + ']');
      await form.locator('[data-first-art-target]').first().waitFor({state:'visible'});
      const specific = {
        mascot:/nome do animal/, sport:/esporte/, matchup:/dois times/, score:/placar/,
        'match_datetime-competition':/data e o horário/, 'home_crest-away_crest':/escudo do time A/,
        'competition-home_crest-away_crest':/competição/, team_crest:/escudo do seu time/,
        'players-player_photos':/dados dos atletas/, players:/nome e a posição/,
        player_photos:/fotos na mesma ordem/, 'title-team_crest':/título/,
        sponsor_logos:/logotipos/
      }[stage];
      if (specific) await info.filter({hasText:specific}).waitFor({state:'visible',timeout:6000});
      for (const key of keys) {
        const item = form.locator(`[data-field="${key}"]`);
        await fillField(item,key);
      }
      if (await form.getAttribute('data-final') === 'true') break;
      await form.getByRole('button',{name:'Continuar',exact:true}).click();
      await page.waitForFunction(({product,stage}) => {
        const current = document.getElementById('integratedChatFrame').contentDocument.querySelector(`[data-first-art-product="${product}"]`);
        return current && current.dataset.stageKey !== stage;
      },{product,stage},{timeout:6000}).catch(async error => {
        throw new Error(product + '/' + stage + ': ' + (await form.innerText()) + '\n' + error.message);
      });
    }
    const review = form.locator('.guided-review');
    await review.waitFor({state:'visible'});
    await form.locator('.guided-title').focus();
    await info.filter({hasText:/Revise as informações/}).waitFor();
    const buttons = review.getByRole('button',{name:/Editar/});
    const edits = await buttons.evaluateAll(nodes => nodes.map(node => ({
      name:node.getAttribute('aria-label') || node.textContent,
      key:node.closest('[data-review-field]')?.dataset.reviewField || (node.getAttribute('aria-label').includes('escudo') ? 'team_crest' : 'mascot_animal')
    })));
    assert.ok(edits.length >= 2);
    const changeKey = {proximo_jogo:'competition', resultado:'score', mascote_uniforme:'mascot_animal',
      escudo3d:'sport', jogador_escudo:'players', contratacao:'players', escalacao:'players', patrocinador:'title'}[product];
    let revised;
    for (const {name,key} of edits) {
      await review.getByRole('button',{name,exact:true}).click();
      const editKey = key === 'match_photo' ? 'photo_mode' : key;
      await form.locator(`[data-field="${editKey}"] [data-first-art-target], [data-field="${editKey}"][data-first-art-target]`).first().waitFor({state:'visible',timeout:8000});
      await info.filter({hasText:/Edite |Altere a resposta/}).waitFor();
      if (key === changeKey) {
        const editing = form.locator(`[data-field="${editKey}"]`);
        await page.waitForFunction(() => window.firstArtPlayback.some(([event,clip]) => event === 'start' && clip === 'edit'), null, {timeout:20000});
        if (key === 'sport') {
          revised = 'Futsal';
          await editing.getByRole('radio',{name:revised,exact:true}).click();
        } else {
          const input = editing.locator('input:not([type="file"],[type="radio"],[type="number"],[hidden]),textarea').first();
          const old = await input.inputValue();
          revised = old.includes('João') ? old.replace('João','Júlio') : key === 'score' ? old.replace('Clube A','Clube Novo') : 'Revisto ' + old;
          if (product === 'proximo_jogo') {
            await input.fill('');
            await form.getByRole('button',{name:/Voltar à revisão/}).click();
            await info.filter({hasText:/corrija o campo indicado/}).waitFor();
            assert.equal(await review.count(),0);
          }
          await input.fill(revised);
          if (revised.includes('\n')) revised = revised.split('\n')[0].split(' | ')[0];
        }
      }
      await form.getByRole('button',{name:/Voltar à revisão/}).click();
      await review.waitFor({state:'visible'});
    }
    assert.ok(revised && (await review.innerText()).includes(revised), `${product} precisa salvar uma edição de verdade`);
    assert.equal(getDraft()?.flow,product);
    assert.ok(played.some(file => file.startsWith(product === 'proximo_jogo' ? 'gallery-proximo-jogo-v2' : 'gallery-' + product)));
    assert.ok(played.includes('edit.mp3'));
    console.log(`PASS ${product} | ${stages.join(' → ')} | ${edits.length} ações Editar`);
  }

  async function verifyHeader(page) {
    const header = page.locator('.vitrineHeader');
    await header.locator('[data-vitrine-login]').waitFor();
    assert.deepEqual(await header.locator('nav button').allTextContents(), [
      'Ganhe 2 artes grátis','Meus pedidos','Ajuda na primeira arte'
    ]);
    const [brand,signup,orders,help,hero,title] = await header.evaluate(element => {
      const buttonSelectors = ['.vitrineBrand','[data-vitrine-login]','[data-vitrine-orders]','#firstArtStart'];
      const buttons = buttonSelectors.map(selector => element.querySelector(selector));
      return [...buttons,document.querySelector('.vitrineHero'),document.querySelector('.vitrineHero h1')].map(node => {
        const {top,bottom,left,width,height} = node.getBoundingClientRect();
        const style = getComputedStyle(node);
        return {top,bottom,left,width,height,appearance:[
          style.fontFamily,style.fontSize,style.fontWeight,style.color,style.backgroundColor,
          style.borderTopWidth,style.borderTopColor,style.borderRadius
        ]};
      });
    });
    if (page.viewportSize().width <= 600) {
      assert.ok(brand.left + brand.width <= orders.left && brand.top < orders.bottom && orders.top < brand.bottom);
      assert.ok(orders.bottom <= signup.top && signup.bottom <= help.top && help.bottom <= hero.top && hero.top < title.top);
      assert.equal(signup.left,hero.left);
      assert.equal(signup.width,hero.width);
      assert.equal(signup.appearance[3],'rgb(255, 255, 255)');
      assert.equal(signup.appearance[4],'rgb(0, 115, 61)');
      assert.ok(signup.height >= 48 && help.height >= 44);
      await page.getByRole('button',{name:'Ver exemplos',exact:true}).waitFor();
      return;
    }
    assert.ok(signup.bottom <= orders.top && orders.bottom <= help.top && help.bottom < title.top,
      `header buttons stack above the title at ${page.viewportSize().width}px`);
    for (const button of [orders,help]) {
      assert.equal(signup.left,button.left);
      assert.equal(signup.width,button.width);
      assert.equal(signup.height,button.height);
      assert.deepEqual(signup.appearance,button.appearance);
    }
  }

  try {
    for (const width of [390,768,1440]) {
      await withPage({width,useCatalog:true}, ({page}) => compareGalleryStyles(page));
    }
    const instagram = 'Mozilla/5.0 (Linux; Android 13; wv) AppleWebKit/537.36 Chrome/132.0.0.0 Mobile Safari/537.36 Instagram 355 Android';
    await withPage({width:360,userAgent:instagram}, async ({page,start}) => {
      await verifyHeader(page);
      assert.equal(await page.locator('#ia4WebviewNotice').isVisible(),false);
      const signup = page.getByRole('button',{name:'Ganhe 2 artes grátis',exact:true});
      let resumeBonusScript;
      const bonusScriptGate = new Promise(resolve => { resumeBonusScript = resolve; });
      await page.route('**/tester-image-bonus.js?*', async route => {
        await bonusScriptGate;
        await route.continue();
      });
      try {
        await page.reload({waitUntil:'commit'});
        await signup.waitFor();
        assert.equal(await page.evaluate(() => Boolean(window.OmascoteTesterBonus)),false);
        await signup.click();
      } finally { resumeBonusScript(); }
      const login = page.locator('#authVisitanteModal');
      await login.getByRole('link',{name:'Entre com o Google',exact:true}).waitFor();
      await page.waitForFunction(() => window.dataLayer.some(event => event[1] === 'campanha_oferta'));
      const events = await page.evaluate(() => window.dataLayer
        .map(event => event[1]).filter(name => ['campanha_vitrine','campanha_primeira_acao','campanha_oferta'].includes(name)));
      assert.deepEqual(events,['campanha_vitrine','campanha_primeira_acao','campanha_oferta']);
      await login.locator('.modalClose').click();
      await start.click();
      await login.getByText('Clique no som para ouvir',{exact:true}).waitFor();
      await login.getByRole('button',{name:'Ouvir instrução'}).waitFor();
      console.log('PASS vitrine móvel no Instagram, oferta imediata, rastreamento e login com áudio');
    });
    await withPage({width:390}, async ({page,start,picker,played,signIn}) => {
      await verifyHeader(page);
      await start.click();
      const login = page.locator('#authVisitanteModal');
      await login.getByRole('button',{name:/Ouvir instrução/}).waitFor();
      await page.waitForFunction(() => window.firstArtPlayback.some(([event,clip]) => event === 'start' && clip === 'login'));
      await login.getByRole('button',{name:'Continuar com Google'}).click();
      await picker.waitFor();
      assert.equal(signIn(),true);
      await page.locator('[data-vitrine-login]').waitFor({state:'hidden'});
      assert.notEqual(await picker.locator('#firstArtTitle').evaluate(node => getComputedStyle(node).clipPath),'none');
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
      assert.match(await page.locator('#firstArtGuide p').innerText(),/escudo do seu time/);
      await page.waitForFunction(() => window.firstArtPlayback.some(([event,clip]) => event === 'ended' && clip === 'field-team_crest'));
      await start.waitFor({state:'hidden'});
      await page.getByRole('button',{name:'O Mascote — início',exact:true}).click();
      await start.waitFor({state:'visible'});
      assert.ok(played.includes('login.mp3'));
    });
    await withPage({width:1440,session:true,bonus:{...activeBonus,remaining:0}}, async ({page,start,picker}) => {
      await page.locator('#testerImageBonusBanner').getByText('0 artes grátis',{exact:true}).waitFor();
      const signup = page.locator('[data-vitrine-login]');
      await signup.waitFor({state:'hidden'});
      const accountUrl = 'https://api.omascote.com.br/me';
      let resumeAccountRequest;
      const accountResponseGate = new Promise(resolve => { resumeAccountRequest = resolve; });
      await page.route(accountUrl, async route => {
        await accountResponseGate;
        await route.fallback();
      });
      try {
        const pendingAccountRequest = page.waitForRequest(accountUrl);
        await page.reload({waitUntil:'domcontentloaded'});
        await pendingAccountRequest;
        await page.waitForFunction(() => Boolean(window.OmascoteTesterBonus));
        assert.equal(await signup.isVisible(),false);
      } finally {
        resumeAccountRequest();
      }
      await page.locator('#testerImageBonusBanner').getByText('0 artes grátis',{exact:true}).waitFor();
      assert.equal(await signup.isVisible(),false);
      await page.getByRole('button',{name:'Meus pedidos',exact:true}).waitFor();
      await start.click();
      await picker.waitFor();
      assert.equal(await page.locator('#authVisitanteModal').isVisible(),false);
      await picker.getByRole('button',{name:'Escudo 3D',exact:true}).click();
      await page.locator('#escudo3dExamples [data-delivery-choice="image"][data-first-art-target]').waitFor();
      assert.equal(await page.locator('#firstArtGuide p').innerText(),'Aqui estão as imagens e os vídeos do Escudo 3D.');
      await page.getByRole('button',{name:'Fechar a instrução'}).click();
      assert.equal(await page.locator('[data-first-art-target]').count(),0);
    });
    await withPage({width:1440,session:true,bonus:activeBonus,useCatalog:true}, async ({page,start,picker}) => {
      await start.click();
      await picker.getByRole('button',{name:'Próximo Jogo',exact:true}).click();
      const gallery = page.locator('#futebolVideoExamples');
      await gallery.getByRole('button',{name:'Escolher imagem',exact:true}).click();
      const form = page.frameLocator('#integratedChatFrame').locator('[data-first-art-product="proximo_jogo"]');
      await form.waitFor({state:'visible'});
      assert.equal(await form.getAttribute('data-first-art-photo'),'Mascote');
      await start.waitFor({state:'hidden'});
    });
    await withPage({width:320,session:true,bonus:inactiveBonus}, async ({page,start,picker}) => {
      await verifyHeader(page);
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
    const allProducts = [
      ['proximo_jogo','Próximo Jogo'],['resultado','Resultado do Jogo'],
      ['mascote_uniforme','Mascote do Time'],['escudo3d','Escudo 3D'],
      ['jogador_escudo','Jogador + Escudo'],['contratacao','Contratação ou Renovação'],
      ['escalacao','Escalação'],['patrocinador','Patrocinadores']
    ];
    for (let index = 0; index < allProducts.length; index += 4) {
      const part = allProducts.slice(index,index + 4);
      const results = await Promise.allSettled(part.map(product =>
        withPage({width:390,session:true,bonus:activeBonus,useCatalog:true}, test => verifyProduct(test,product))));
      const errors = results.flatMap((result, offset) => result.status === 'rejected' ? [new Error(part[offset][0] + ': ' + result.reason.stack)] : []);
      if (errors.length) throw new AggregateError(errors,'Falha na revisão dos produtos');
    }
    console.log('PASS primeira arte: cabeçalho, narração, Gmail, lista, navegação, cota usada e retorno do navegador externo.');
  } finally {
    await browser.close();
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
