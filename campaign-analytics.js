/* Campaign measurement. Only campaign tags and fixed interface metadata leave this module. */
(() => {
  'use strict';
  if (window.frameElement?.id === 'engine' && window.parent.OmascoteCampaign?.connectGoogle) {
    window.OmascoteCampaign = window.parent.OmascoteCampaign;
    window.OmascoteCampaign.connectGoogle(window);
    return;
  }
  const chat = document.body.hasAttribute('data-campaign-chat');
  if (!chat && (document.body.dataset.vitrine !== 'true' || document.body.dataset.page !== 'home' ||
      (typeof ia4RotaPublicaAtual === 'function' && ia4RotaPublicaAtual()))) return;

  const currentUrl = new URL(location.href);
  const pagePath = window.frameElement?.id === 'engine' ? window.parent.location.pathname : currentUrl.pathname;
  const ua = navigator.userAgent;
  const socialApp = [/Messenger|Orca-Android/i, /Instagram/i, /WhatsApp/i, /FBAN|FBAV|FB_IAB|FB4A|FBIOS/i]
    .findIndex(pattern => pattern.test(ua));
  const system = [/Android/i, /iPhone|iPad|iPod/i, /Windows/i, /Macintosh|Mac OS X/i]
    .findIndex(pattern => pattern.test(ua));
  const environment = typeof ia4DetectarAmbienteNavegacao === 'function' ? ia4DetectarAmbienteNavegacao() : {
    appSocial:['messenger','instagram','whatsapp','facebook'][socialApp],
    sistema:['android','ios','windows','macos'][system],
    navegadorInterno:socialApp >= 0 && !document.referrer.startsWith('android-app://') &&
      currentUrl.searchParams.get('omascote_app') !== '1' && currentUrl.searchParams.get('modo_app') !== '1' &&
      !matchMedia('(display-mode: standalone)').matches
  };
  const api = document.querySelector('meta[name="omascote-api-base"]')?.content;
  const endpoint = api && new URL('/evento', api);
  const test = document.querySelector('meta[name="omascote-environment"]')?.content === 'local-real' ||
    (chat && !['/app','/app.html','/app/'].includes(pagePath));
  const surface = chat ? 'chat' : 'vitrine';
  const storageKey = test ? 'omascote_campaign_preview' : 'omascote_campaign_visit_v1';
  const handoffKey = 'oa_j';
  const idPattern = /^[a-f0-9]{32}$/;
  const sessionTimeout = 30 * 60 * 1000;
  const form = new Set(['aba_visitada', 'aba_bloqueio']);
  const chatActions = new Set(['produto','galeria','exemplo_video','versao','modelo','formato','mensagem',
    'campo','anexo','opcional','envio_tentado','saldo_aberto','pacote_escolhido','pedidos_abertos',
    'historico_aberto','whatsapp_aberto','login_aberto','oferta','ajuda','chat_tentou_reabrir']);
  const allowed = new Set([
    'chegada', 'vitrine', 'rolagem', 'primeira_acao', 'oferta', 'ajuda', 'login_aberto',
    'google_iniciado', 'google_credencial', 'google_confirmado', 'bonus_disponivel', 'catalogo_guiado',
    'navegador_saida', 'navegador_chegada', 'link_copiado', 'produto', 'galeria',
    'versao', 'modelo', 'formulario', 'validacao', 'pedido_aceito', 'bonus_usado',
    'pix_aberto', 'pix_confirmado', 'download', 'saida_observada',
    'chat_pronto','chat_erro','pedido_erro','login_confirmado','login_erro','login_fechado',
    'login_tentado','arte_exibida','pix_copiado','video_previa', ...chatActions
  ]);
  const products = new Set([
    'mascote_uniforme','escudo3d','proximo_jogo','resultado','jogador_escudo',
    'contratacao','escalacao','patrocinador','proximo_jogo_jogador','resultado_jogo_jogador'
  ]);
  const params = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_id', 'utm_content', 'utm_source_platform'];
  const tagValue = value => /^[\p{L}\p{N} _+.-]{1,96}$/u.test(value || '') ? value : '';
  const keyValue = value => /^[a-zA-Z0-9_/-]{1,72}$/.test(value || '') ? value : '';
  const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2,'0')).join('');
  const campaign = Object.fromEntries(params.map(key => [key, tagValue(currentUrl.searchParams.get(key))]).filter(([, value]) => value));
  const attribution = JSON.stringify(campaign);
  const [inbound, handedAt] = (currentUrl.searchParams.get(handoffKey) || '').split('.');
  const handoffAge = Date.now() - Number.parseInt(handedAt,36);
  const isHandoff = idPattern.test(inbound) && /^[a-z0-9]{8,10}$/.test(handedAt || '') &&
    handoffAge >= -60000 && handoffAge < sessionTimeout && !environment.navegadorInterno;
  if (currentUrl.searchParams.has(handoffKey)) {
    currentUrl.searchParams.delete(handoffKey);
    history.replaceState(history.state, '', currentUrl);
  }

  let previous;
  try { previous = JSON.parse(sessionStorage.getItem(storageKey) || 'null'); } catch {}
  const reusable = previous?.surface === surface && idPattern.test(previous?.id || '') && Date.now() - previous.updated < sessionTimeout &&
    (attribution === '{}' || previous.attribution === attribution);
  const continuation = isHandoff && (!reusable || previous.id !== inbound);
  const visit = continuation || !reusable
    ? {id:continuation ? inbound : randomId(), attribution, campaign, surface, action:continuation && !chat, stage:'chegada'}
    : previous;
  const insideBrowser = environment.navegadorInterno ? 'interno' : 'externo';
  const dimensions = {
    ...visit.campaign,
    ambiente_navegacao:insideBrowser,
    aplicativo_origem:keyValue(environment.appSocial) || 'navegador',
    dispositivo:keyValue(environment.sistema) || 'outro',
    superficie:surface
  };
  const sent = new Set();
  let batch = [];
  let timer = null;
  let sending = 0;
  const googleQueue = [];
  let googleWindow = window;
  let lastPageState = '';
  let timeVisible = 0;
  let visibleFrom = document.hidden ? null : performance.now();
  const visibleMs = () => Math.round(timeVisible + (visibleFrom === null ? 0 : performance.now() - visibleFrom));

  function save() {
    try { sessionStorage.setItem(storageKey, JSON.stringify({...visit, updated:Date.now()})); } catch {}
  }

  function schedule(delay = 600) {
    if (timer === null && batch.length && endpoint && !test) timer = setTimeout(() => flush(),delay);
  }
  function flush(urgent = false) {
    clearTimeout(timer);
    timer = null;
    if (!endpoint || test || (!urgent && sending) || !batch.length) return;
    const events = batch.splice(0,24);
    let retry = false;
    sending++;
    void fetch(endpoint, {
      method:'POST', headers:{'Content-Type':'application/json'}, credentials:'omit',
      keepalive:true, body:JSON.stringify({sessao:visit.id,eventos:events})
    }).then(response => {
      if (!response.ok) throw new Error('Campaign collection unavailable');
    }).catch(() => {
      batch = [...events, ...batch].slice(0,72);
      retry = true;
    }).finally(() => {
      sending--;
      schedule(retry ? 5000 : 100);
    });
  }

  function track(step, meta = {}, {once = '', stage = true, immediate = false, orderRef = ''} = {}) {
    if (!allowed.has(step) || (once && sent.has(once))) return;
    if (once) sent.add(once);
    if (chat && chatActions.has(step)) action(step);
    const product = products.has(meta.produto) ? meta.produto : '';
    const detail = {};
    for (const key of ['alvo','etapa_formulario','versao','formato','tipo_pedido','ultima_etapa','interacao']) {
      const value = keyValue(meta[key]);
      if (value) detail[key] = value;
    }
    if (product) detail.produto = product;
    if (Number.isInteger(meta.tempo_visivel_ms)) detail.tempo_visivel_ms = Math.max(0,meta.tempo_visivel_ms);
    const name = 'campanha_' + step;
    const google = {...dimensions, ...detail, etapa_campanha:step};
    // The correlation identifiers are for the site's collector only.
    if (step !== 'video_previa') {
      if (googleWindow.OmascoteAnalyticsReady) googleWindow.gtag?.('event',name,google);
      else if (!test && googleQueue.length < 72) googleQueue.push([name,google]);
    }
    if (stage) visit.stage = step;
    if (stage) visit.product = product;
    save();
    if (!endpoint || test) return;
    const reference = ['pedido_aceito','video_previa','pix_aberto','pix_copiado'].includes(step) && /^[a-zA-Z0-9_-]{1,120}$/.test(orderRef) ? orderRef : '';
    if (batch.length < 72) batch.push({
      e:name, p:{...google, evento_id:randomId(), ocorrido_em_ms:Date.now(), marca_etapa:stage ? 1 : 0,
        ...(reference ? {pedido_ref:reference} : {})},
      url:pagePath, produto:product, sessao:visit.id
    });
    if (immediate) flush(true);
    else schedule();
  }

  function action(target) {
    if (visit.action) return;
    recordStorefront();
    visit.action = true;
    track('primeira_acao',{alvo:target},{stage:false,immediate:true});
  }

  function handoff(url) {
    const destination = new URL(url.href);
    if (environment.navegadorInterno && destination.origin === location.origin &&
        ['/app', '/app.html', '/app2', '/app2.html'].includes(destination.pathname)) {
      destination.searchParams.set(handoffKey,visit.id + '.' + Date.now().toString(36));
    }
    return destination;
  }

  function screen(event, data) {
    if (!form.has(event)) return;
    const tab = keyValue(data.aba_id);
    const product = products.has(data.produto) ? data.produto : (tab === 'exemplos' ? 'escudo3d' : '');
    const detail = {produto:product,etapa_formulario:tab.split('/').slice(1).join('/')};
    if (event === 'aba_bloqueio') {
      track('validacao',{...detail,alvo:data.acao},{stage:false});
    } else if (tab === 'login' || tab === 'cadastro') {
      track('login_aberto');
    } else if (tab === 'exemplos' || tab.startsWith('exemplos/')) {
      track('galeria',{produto:product});
    } else if (product && Number(data.etapa) > 0) {
      track('formulario',detail);
    }
  }

  function connectGoogle(view) {
    googleWindow = view;
    const send = () => {
      if (googleWindow !== view || !view.OmascoteAnalyticsReady) return;
      for (const event of googleQueue.splice(0)) view.gtag?.('event', ...event);
    };
    view.addEventListener('omascote:analytics-ready', send, {once:true});
    send();
  }

  function scroll() {
    if (visit.scrolled) return;
    visit.scrolled = true;
    track('rolagem');
  }

  window.OmascoteCampaign = Object.freeze({track,action,screen,handoff,scroll,connectGoogle});
  connectGoogle(window);
  if (chat && continuation) track('chegada',{}, {immediate:true});
  if (continuation) track('navegador_chegada',{}, {immediate:true});
  else if (!reusable) track('chegada',{}, {immediate:true});
  else save();

  const home = document.getElementById('vitrineHome');
  function recordStorefront() {
    if (home && !home.hidden && home.getClientRects().length) track('vitrine',{}, {once:'vitrine',stage:false});
  }
  if (!chat) requestAnimationFrame(() => requestAnimationFrame(recordStorefront));
  document.addEventListener('click', event => {
    if (!event.isTrusted || !(event.target instanceof Element)) return;
    const button = event.target.closest('button, a, select, summary');
    if (!button || button.disabled) return;
    if (button.matches('[data-vitrine-login]')) return; // The early button handler also sees clicks before this script loads.
    if (button.id === 'firstArtStart') {
      action('ajuda'); track('ajuda');
    } else if (button.matches('[data-vitrine-chat],[data-vitrine-options],[data-vitrine-orders]')) {
      action(button.matches('[data-vitrine-orders]') ? 'pedidos' : 'atendimento');
    } else if (button.matches('[data-vitrine-product]')) {
      action('produto');
    } else if (button.closest('.vitrineHeader,#vitrineHome,#authVisitanteModal,#firstArtCatalog')) {
      if (!button.matches('.googleLoginWebviewOpen,#ia4WebviewCopyLink,#ia4WebviewOpen') &&
          !button.closest('.socialSignupActions')) action('outra_acao');
    }
  },true);
  window.addEventListener('scroll', () => {
    if (visit.scrolled || !home || home.hidden || window.scrollY < 120 || visit.action) return;
    scroll();
  },{passive:true});

  function sendPageState() {
    const name = visit.action ? 'com_acao' : visit.scrolled ? 'apenas_rolou' : 'so_abriu';
    const signature = visit.stage + ':' + name + ':' + (visit.product || '');
    if (signature !== lastPageState) {
      lastPageState = signature;
      track('saida_observada',{ultima_etapa:visit.stage,interacao:name,tempo_visivel_ms:visibleMs(),produto:visit.product},
        {stage:false,immediate:true});
    }
    flush(true);
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (visibleFrom !== null) timeVisible += performance.now() - visibleFrom;
      visibleFrom = null;
      sendPageState();
    } else {
      visibleFrom = performance.now();
      lastPageState = '';
    }
  });
  window.addEventListener('pagehide',sendPageState);
})();
