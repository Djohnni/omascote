(() => {
  'use strict';
  const engine = document.getElementById('engine');
  const startup = document.getElementById('startup');
  const back = document.getElementById('back');
  const variants = document.getElementById('versions');
  const notice = document.getElementById('notice');
  const generation = document.getElementById('generation');
  const generationStatus = document.getElementById('generation-status');
  const generationTime = document.getElementById('generation-time');
  const generationBars = document.getElementById('generation-bars');
  const generationOrders = document.getElementById('generation-orders');
  const productButtons = [...document.querySelectorAll('[data-product]')];
  const nextMatch = document.querySelector('[data-product="proximo_jogo"]');
  const bonus = document.querySelector('[data-action="bonus"]');
  const formatButtons = [...document.querySelectorAll('[data-format]')];
  const secondsPerBar = 50;
  const matchVersion = { Mascote: 'P1', Jogador: 'P2', Time: 'P3', 'Sem foto': 'P4' };

  let nativeApp;
  let chatFrame;
  let format = 'image';
  let selectedProduct = '';
  let requestedPhotoMode = '';
  let activeGeneration;

  function showNotice(message = '') {
    notice.textContent = message;
    notice.hidden = !message;
  }

  function install(doc, type, url) {
    if (doc.querySelector('[data-app-teste="' + type + '"]')) return;
    const resource = doc.createElement(type === 'skin' ? 'script' : 'link');
    resource.dataset.appTeste = type;
    if (type === 'skin') resource.src = url;
    else {
      resource.rel = 'stylesheet';
      resource.href = url;
    }
    doc.head.append(resource);
  }

  function syncChat() {
    if (nativeApp) nativeApp.document.body.dataset.testeFormat = format;
    if (!chatFrame?.contentDocument?.getElementById('root')) return;
    const doc = chatFrame.contentDocument;
    doc.body.classList.add('teste-chat');
    doc.body.dataset.testeFormat = format;
    doc.body.dataset.testePhotoMode = requestedPhotoMode;
    install(doc, 'theme', '/app-teste/engine.css?v=2');
    install(doc, 'skin', '/app-teste/form.js?v=3');
    doc.defaultView.dispatchEvent(new doc.defaultView.Event('omascote:teste-format'));
  }

  function showVersions(open) {
    variants.hidden = !open;
    engine.inert = open;
    nextMatch.setAttribute('aria-expanded', String(open));
    if (open) variants.querySelector('[data-close-versions]').focus();
  }

  function showNative(open) {
    nativeApp.document.body.classList.toggle('teste-native', open);
    back.hidden = !open;
  }

  function openChat() {
    showNative(false);
    nativeApp.abrirAtendimentoIntegrado();
  }

  function openProduct(button, photoMode = '') {
    if (!nativeApp) return showNotice('Aguarde o chat carregar.');
    showVersions(false);
    openChat();
    requestedPhotoMode = photoMode;
    syncChat();
    const product = button.dataset.product;
    if (!nativeApp.OmascoteVitrine.openProduct(button, product)) {
      return showNotice('Aguarde o atendimento atual antes de trocar de produto.');
    }
    selectedProduct = product;
    productButtons.forEach(item => item.setAttribute('aria-pressed', String(item === button)));
    showNotice();
  }

  function openAction(action) {
    showVersions(false);
    if (!nativeApp) return showNotice('Aguarde o chat carregar.');
    showNotice();
    if (action === 'orders') {
      showNative(true);
      nativeApp.document.body.classList.remove('vitrineGuidedActive');
      nativeApp.abrirPedidosPeloAtendimento();
    } else if (action === 'bonus') {
      nativeApp.abrirCadastroVisitanteModal();
    } else {
      openChat();
      nativeApp.document.getElementById('firstArtStart')?.click();
    }
  }

  function updateGeneration(process) {
    const { bars, startedAt, orders, mode } = process;
    const pending = orders.some(order => order.paymentPending);
    const complete = orders.every(order => order.ready);
    const failed = orders.some(order => order.failed);
    const total = bars.length * secondsPerBar;
    const elapsed = startedAt === null ? 0 : (Date.now() - startedAt) / 1000;
    bars.forEach((bar, index) => {
      bar.value = complete ? secondsPerBar : Math.max(0, Math.min(secondsPerBar, elapsed - index * secondsPerBar));
    });
    const remaining = Math.max(0, Math.ceil(total - elapsed));
    const minutes = Math.floor(remaining / 60);
    const seconds = remaining % 60;
    generationTime.textContent = pending || failed || complete || !remaining ? '' :
      minutes ? minutes + ' min ' + seconds + ' s' : seconds + ' s';
    const message = failed ? 'O pedido precisa de atenção' :
      complete ? 'Arte pronta' :
      pending ? 'Aguardando confirmação do pagamento' :
      !remaining ? 'Aguardando a finalização da arte…' :
      mode === 'image_video' ? 'Gerando vídeo…' : 'Gerando imagem…';
    if (generationStatus.textContent !== message) generationStatus.textContent = message;
    if (complete || failed) {
      clearInterval(process.tick);
      clearTimeout(process.poll);
    }
  }

  async function refreshOrderStatus(process) {
    if (activeGeneration !== process) return;
    try {
      const token = localStorage.getItem('omascote_token');
      const api = nativeApp.OMASCOTE_API_BASE_RESOLVED;
      if (token && api) {
        const response = await fetch(new URL('/meus-pedidos', api), {
          headers: { Authorization: 'Bearer ' + token },
          cache: 'no-store',
          signal: AbortSignal.timeout?.(8000)
        });
        const data = response.ok ? await response.json() : null;
        if (activeGeneration !== process) return;
        if (Array.isArray(data?.pedidos)) {
          for (const order of process.orders) {
            const current = data.pedidos.find(item => String(item.id) === order.id);
            if (!current) continue;
            const status = String(current.status || '').toLowerCase();
            order.paymentPending = current.pagamento_pendente === true || status === 'aguardando_pagamento';
            order.ready = status === 'pronto' && !order.paymentPending;
            order.failed = /erro|falh|cancelad/.test(status);
          }
          if (!process.orders.some(order => order.paymentPending) && process.startedAt === null) {
            process.startedAt = Date.now();
          }
        }
      }
    } catch {
      // A temporary connection failure does not show the order as finished.
    }
    if (activeGeneration !== process) return;
    updateGeneration(process);
    if (!process.orders.every(order => order.ready) && !process.orders.some(order => order.failed)) {
      process.poll = setTimeout(() => void refreshOrderStatus(process), 10000);
    }
  }

  function showGeneration(result, mode) {
    const orders = result?.orders?.filter(order => order.id);
    if (!result?.ok || !orders?.length) return;
    clearInterval(activeGeneration?.tick);
    clearTimeout(activeGeneration?.poll);
    const count = mode === 'image_video' ? 4 : 1;
    const bars = Array.from({ length: count }, (_, index) => {
      const bar = document.createElement('progress');
      bar.max = secondsPerBar;
      bar.value = 0;
      bar.setAttribute('aria-label', count === 1 ? 'Progresso estimado da imagem' : 'Etapa estimada ' + (index + 1) + ' de 4');
      return bar;
    });
    generationBars.replaceChildren(...bars);
    generation.hidden = false;
    generationOrders.hidden = false;
    const process = {
      bars,
      orders: orders.map(order => ({ id: String(order.id), paymentPending: order.paymentPending === true })),
      mode,
      startedAt: orders.some(order => order.paymentPending) ? null : Date.now()
    };
    activeGeneration = process;
    updateGeneration(process);
    process.tick = setInterval(() => updateGeneration(process), 100);
    void refreshOrderStatus(process);
  }

  function connect() {
    const app = engine.contentWindow;
    const doc = engine.contentDocument;
    if (!doc?.getElementById('integratedChatFrame') || !app.OmascoteVitrine) {
      startup.textContent = 'Não foi possível abrir o chat. Atualize a página para tentar de novo.';
      return;
    }
    if (nativeApp === app && doc.body.classList.contains('teste-engine')) return;
    nativeApp = app;
    chatFrame = doc.getElementById('integratedChatFrame');
    doc.body.classList.add('teste-engine');
    install(doc, 'theme', '/app-teste/engine.css?v=2');
    const originalBonus = doc.querySelector('[data-vitrine-login]');
    if (originalBonus) {
      const syncBonus = () => { bonus.hidden = originalBonus.hidden; };
      new MutationObserver(syncBonus).observe(originalBonus, { attributes: true, attributeFilter: ['hidden'] });
      syncBonus();
    }
    const seenGalleries = new WeakSet();
    new MutationObserver(() => {
      const gallery = doc.getElementById('futebolVideoExamples');
      if (!gallery || seenGalleries.has(gallery)) return;
      seenGalleries.add(gallery);
      const picker = gallery.dataset.productId === 'proximo_jogo' && gallery.querySelector('[data-first-art-version]');
      const choice = matchVersion[requestedPhotoMode];
      if (picker && choice && picker.querySelector('option[value="' + choice + '"]')) {
        picker.value = choice;
        picker.dispatchEvent(new app.Event('change', { bubbles: true }));
      }
    }).observe(doc.querySelector('main > .wrap'), { childList: true });
    syncChat();
    const orders = new Map();
    app.addEventListener('message', event => {
      if (event.source !== chatFrame.contentWindow || event.origin !== location.origin) return;
      if (event.data?.type === 'omascote-chat:create-order' || event.data?.type === 'omascote-chat:create-order-batch') {
        const values = event.data.draft?.values || event.data.items?.[0]?.draft?.values;
        orders.set(event.data.requestId, values?.delivery_mode === 'image_video' ? 'image_video' : 'image');
      }
      if (['omascote-chat:open-account', 'omascote-chat:open-orders'].includes(event.data?.type)) showNative(true);
      if (event.data?.type === 'omascote-chat:guided-home') openChat();
      if (event.data?.type === 'omascote-chat:visual-result') showNotice(event.data.ok ? '' : event.data.error);
    });
    const listenForResults = () => {
      syncChat();
      chatFrame.contentWindow.addEventListener('message', event => {
        if (event.source !== app || event.origin !== location.origin || event.data?.type !== 'omascote-chat:order-result') return;
        const mode = orders.get(event.data.requestId);
        orders.delete(event.data.requestId);
        if (mode) showGeneration(event.data.result, mode);
      });
    };
    chatFrame.addEventListener('load', listenForResults);
    if (chatFrame.contentDocument?.getElementById('root')) listenForResults();
    openChat();
    engine.setAttribute('aria-busy', 'false');
    startup.hidden = true;
  }

  formatButtons.forEach(button => {
    button.addEventListener('click', () => {
      format = button.dataset.format;
      formatButtons.forEach(item => item.setAttribute('aria-pressed', String(item === button)));
      syncChat();
    });
  });
  productButtons.forEach(button => {
    button.addEventListener('click', () => {
      if (button === nextMatch) showVersions(variants.hidden);
      else openProduct(button);
    });
  });
  document.querySelectorAll('[data-match-style]').forEach(button => {
    button.addEventListener('click', () => openProduct(nextMatch, button.dataset.matchStyle));
  });
  document.querySelector('[data-close-versions]').addEventListener('click', () => {
    showVersions(false);
    (productButtons.find(button => button.dataset.product === selectedProduct) || nextMatch).focus();
  });
  variants.addEventListener('keydown', event => {
    if (event.key === 'Escape') variants.querySelector('[data-close-versions]').click();
  });
  document.querySelectorAll('[data-action]').forEach(button => {
    button.addEventListener('click', () => openAction(button.dataset.action));
  });
  back.addEventListener('click', openChat);
  engine.addEventListener('load', connect);
  if (engine.contentDocument?.readyState === 'complete' && engine.contentDocument.getElementById('integratedChatFrame')) connect();
})();
