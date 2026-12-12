// Offline. Exercise the public gallery and checkout bridge without calling any service.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const read = file => fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const html = read('app.html');
const between = (from,to) => {
  const start = html.indexOf(from), end = html.indexOf(to,start);
  assert.ok(start >= 0 && end > start, from);
  return html.slice(start,end);
};
const noop = () => {};
const node = tag => ({
  tag, dataset:{}, children:[], classList:{contains:() => true,add:noop,remove:noop},
  append(...children){this.children.push(...children);},
  replaceChildren(){this.children=[];}, remove:noop, pause:noop, play:noop,
  setAttribute(name,value){this[name]=value;}, getAttribute(name){return this[name];}, addEventListener:noop
});
const find = (el,tag) => typeof el === 'string' ? [] : [...(el.tag === tag ? [el] : []),...el.children.flatMap(child => find(child,tag))];
const product = 'proximo_jogo';
const data = {
  available:true, duelo:{available:true,cents:990,duration_seconds:20},
  catalog:['mask','person','team','bare','desc'].map((kind,index) => ({
    product,kind,code:'P'+(index+1),title:kind,
    options:[{id:kind+'-B',title:'Modelo B',cents:2500},{id:kind+'-A',title:'Modelo A',cents:1890}]
  }))
};

async function setup(response = data) {
  const document = {body:node('body'),createElement:node};
  const window = {document,addEventListener:noop,omascotePrecoArteChat:() => '1 crédito de vídeo'};
  window.parent = window;
  const ui = vm.createContext({window,document,AbortSignal,localStorage:{getItem:() => ''},
    fetch:async () => ({ok:true,json:async () => response})});
  vm.runInContext(read('atendimento/futebol-quote.js'),ui);
  vm.runInContext(read('atendimento/futebol-examples.js'),ui);
  const gallery = window.OmascoteFutebol;
  let seed;
  await gallery.open(product,{name:'Próximo Jogo'},choice => {seed=choice;});
  const box = document.body.children.at(-1);
  const cards = () => find(box,'article');
  const choose = index => {
    find(cards()[index],'button').at(-1).onclick();
    return seed;
  };
  const sent = [];
  const ctx = vm.createContext({
    document,window,integratedChatFrame:{contentWindow:window},PRODUCTS:{[product]:{flyerTipo:product}},
    CLEAN_PRODUCT_SCHEMA_VERSION:2,FormData,File:require('node:buffer').File,ArrayBuffer,URL,
    Image:class {naturalWidth=320;naturalHeight=240; async decode(){}},
    getProductDefaultScenarioId:()=>'atual',omascoteChatClientRequestId:()=>'offline',
    getCleanProductSchema:()=>({endpoint:'/pedidos',fields:[
      {key:'home_crest',type:'file',legacyName:'escudo1'},{key:'away_crest',type:'file',legacyName:'escudo2'},
      {key:'match_photo',type:'file',legacyName:'mascote'}]}),
    token:'offline',API_BASE:'https://test.invalid',ia4EstaEmModoApp:()=>false,
    modoProgressoPedido:fields=>fields.delivery_mode,omascoteSaldoPagoArtes:()=>({video:2}),
    appendIa4AccessContext:noop,appendOrderClientRequest:noop,buildOrderCreationHeaders:noop,
    ia4AppModeHeaders:noop,ia4TratarAuthInvalida:noop,ia4Track:noop,atualizarTopoProducao:noop,
    mostrarAvisoPedido:noop,refreshMe:noop,carregarHistorico:noop,destacarMeusPedidos:noop,
    fetch:async (url,options)=>{assert.equal(url,'https://test.invalid/pedidos');sent.push(options.body);return {ok:true};},
    omascoteRequisicaoComAcessoApp:async send=>({response:await send(),data:{ok:true}})
  });
  vm.runInContext([
    between('function omascoteChatSportContext(', 'function omascoteChatClientRequestId('),
    between('function appendCleanTextLegacy(', 'function getIa4AccessContext('),
    between('function buildLegacyFormDataFromClean(', 'function buildEscudo3dLegacyFormData('),
    between('async function omascoteChatValidateDueloImages(', 'async function omascoteChatSubmitOrderBatch(')
  ].join('\n'),ctx);
  return {ctx,gallery,box,cards,choose,sent};
}
const draft = seed => ({flow:product,values:{sport:'Futebol',matchup:'Alfa FC x Realzinho FC',
  match_datetime:'14/12/26 às 11:00',competition:'Futebol',...seed}});
const file = field => ({field,name:field+'.png',type:'image/png',bytes:new ArrayBuffer(32)});
const crests = () => [file('home_crest'),file('away_crest')];

test('O modelo avulso tem exemplo, preço e duração próprios em todas as versões',async ()=>{
  const {gallery,box,cards,choose} = await setup();
  assert.equal(gallery.minimum(product),990);
  assert.equal(gallery.minimum('resultado'),null);
  const select = find(box,'select')[0];
  for(const row of data.catalog){
    select.value=row.code;
    select.onchange();
    assert.equal(cards().length,4);
    const card=cards()[1];
    assert.equal(find(card,'h3')[0].textContent,'Duelo de Escudos');
    assert.match(find(card,'strong')[0].textContent,/R\$\s*9,90/);
    assert.match(find(card,'p').at(-1).textContent,/narrado · 20 s · 1080p/);
    find(card,'button')[0].onclick();
    const preview=find(card,'video')[0];
    assert.match(preview.poster,/duelo_20\.jpg\?/);
    assert.match(preview.src,row.kind === 'bare' ? /duelo_20_escudos\.mp4\?/ : /duelo_20\.mp4\?/);
    if(['team','person'].includes(row.kind)){
      assert.match(find(card,'p').at(-1).children.at(-1),/foto do (time|jogador) aparece no lugar do mascote/);
    }
    assert.equal(find(cards()[2],'strong')[0].textContent,'1 crédito de vídeo');
  }
  assert.equal(choose(1).video_model,'duelo');
});

test('O checkout mantém os escudos e a foto ou descrição sem consumir crédito ou bônus',async ()=>{
  for(const [mode,role] of [['Sem foto'],['Jogador','player_photo'],['Time','team_photo'],
      ['Mascote','mascot_photo'],['Não tenho mascote','mascot_photo']]){
    const {ctx,sent,choose}=await setup();
    const order=draft({...choose(1),photo_mode:mode,mascot_description:'Lobo cinza de coroa dourada'});
    const records=crests();
    if(role && mode !== 'Não tenho mascote') records.push(file('match_photo'));
    if(mode === 'Mascote') records.push(file('uniform_image')); // stale draft from a different model
    await ctx.omascoteChatSubmitOrders(order,records,{});
    assert.equal(sent.length,1);
    const body=sent[0], fields=JSON.parse(body.get('fields_json'));
    assert.equal(fields.video_model,'duelo');
    assert.equal(fields.delivery_mode,'image_video');
    assert.equal(fields.match_datetime,'14/12/26 às 11:00');
    assert.equal(fields.match_photo_type,role);
    assert.equal(fields.photo_mode,mode === 'Não tenho mascote' ? 'mascot_description' : undefined);
    assert.equal(body.has('mascote'),!!role && mode !== 'Não tenho mascote');
    assert.ok(body.has('escudo1') && body.has('escudo2'));
    for(const key of ['art_credit_checkout','art_credit_required','image_bonus_required','camiseta']) assert.ok(!body.has(key),key);
    for(const key of ['futebol_scene','futebol_price_cents']) assert.equal(fields[key],undefined);
  }
});

test('Imagem e os dois vídeos anteriores mantêm seleção, preço e créditos', async ()=>{
  const image=await setup();
  assert.equal(image.choose(0).delivery_mode,'image');
  for(const rank of [0,1]){
    const {choose,ctx,sent}=await setup();
    const seed=choose(2+rank);
    assert.equal(Number(seed.futebol_rank),rank);
    await ctx.omascoteChatSubmitOrders(draft({...seed,photo_mode:'Time',futebol_scene:''}),[...crests(),file('match_photo')],{});
    const fields=JSON.parse(sent[0].get('fields_json'));
    assert.equal(fields.video_model,'omni');
    assert.equal(fields.futebol_scene,['team-A','team-B'][rank]);
    assert.equal(fields.futebol_price_cents,[1890,2500][rank]);
    assert.equal(sent[0].get('art_credit_required'),'1');
  }
});

test('A disponibilidade do Duelo é independente e uma seleção antiga nunca vira outro vídeo', async ()=>{
  const solo=await setup({...data,available:false,catalog:[]});
  assert.equal(solo.cards().length,2);
  const seed=solo.choose(1);
  for(const duelo of [null,{...data.duelo,available:false},{...data.duelo,cents:1890}]){
    const {ctx,cards}=await setup({...data,duelo});
    assert.equal(cards().length,3);
    assert.throws(()=>ctx.omascoteChatBuildCleanOrders(draft(seed),crests()),/Duelo de Escudos/);
  }
});

test('O checkout bloqueia dados, arquivos e dimensões inválidos antes de cobrar',async ()=>{
  const {ctx,choose,sent}=await setup();
  const seed=choose(1);
  const submit=(override,records=crests())=>ctx.omascoteChatSubmitOrders(draft({...seed,...override}),records,{});
  for(const bad of [{sport:'Basquete'},{delivery_mode:'image'},{futebol_scene:'bare-A'},
      {matchup:'a'.repeat(71)+' x B'},{competition:'c'.repeat(101)},{venue:'v'.repeat(121)},
      {section_title:'t'.repeat(81)},{photo_mode:'Jogador'}]) await assert.rejects(submit(bad));
  await assert.rejects(submit({},[file('home_crest')]),/escudo/);
  await assert.rejects(submit({},[{...file('home_crest'),bytes:new ArrayBuffer(10*1024*1024+1)}]),/10 MB/);
  for(const [width,height] of [[63,300],[5000,4001]]){
    ctx.Image=class {naturalWidth=width;naturalHeight=height;async decode(){}};
    await assert.rejects(submit({}),/megapixels/);
  }
  assert.equal(sent.length,0);
});
