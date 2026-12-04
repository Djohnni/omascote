(() => {
  'use strict';
  const engine = document.getElementById('engine');
  const startup = document.getElementById('startup');
  const back = document.getElementById('back');
  const variants = document.getElementById('versions');
  const modelOptions = document.getElementById('model-options');
  const modelTitle = document.getElementById('model-options-title');
  const modelList = document.getElementById('model-options-list');
  const notice = document.getElementById('notice');
  const generation = document.getElementById('generation');
  const generationStatus = document.getElementById('generation-status');
  const generationTime = document.getElementById('generation-time');
  const generationBars = document.getElementById('generation-bars');
  const productButtons = [...document.querySelectorAll('[data-product]')];
  const nextMatch = document.querySelector('[data-product="proximo_jogo"]');
  const bonus = document.querySelector('[data-action="bonus"]');
  const formatButtons = [...document.querySelectorAll('[data-format]')];
  const secondsPerBar = 50;
  const matchVersion = { Mascote: 'P1', Jogador: 'P2', Time: 'P3', 'Sem foto': 'P4' };
  const announcementVersion = { Contratado: 'C1', Renovado: 'C2' };
  const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

  let nativeApp;
  let chatFrame;
  let boundChatDocument;
  let format = 'image';
  let selectedProduct = '';
  let requestedPhotoMode = '';
  let requestedAnnouncement = '';
  let activeGeneration;
  let cancelModelSelection;
  const deliveries = window.createTestDeliveries(() => {
    if (activeGeneration) updateGeneration(activeGeneration);
  });

  function showNotice(message = '') {
    notice.textContent = message;
    notice.hidden = !message;
  }

  function install(doc, type, url) {
    const installed = doc.querySelector('[data-app-teste="' + type + '"]');
    if (installed) return installed;
    const resource = doc.createElement(type === 'theme' ? 'link' : 'script');
    resource.dataset.appTeste = type;
    if (type !== 'theme') resource.src = url;
    else {
      resource.rel = 'stylesheet';
      resource.href = url;
    }
    doc.head.append(resource);
    return resource;
  }

  function syncChat() {
    if (nativeApp) nativeApp.document.body.dataset.testeFormat = format;
    if (!chatFrame?.contentDocument?.getElementById('root')) return;
    const doc = chatFrame.contentDocument;
    doc.body.classList.add('teste-chat');
    doc.body.dataset.testeFormat = format;
    doc.body.dataset.testePhotoMode = requestedPhotoMode;
    doc.body.dataset.testeAnnouncement = requestedAnnouncement;
    const theme = install(doc, 'theme', '/app-teste/engine.css?v=16');
    const skin = install(doc, 'skin', '/app-teste/form.js?v=16');
    if (boundChatDocument !== doc) {
      boundChatDocument = doc;
      engine.setAttribute('aria-busy', 'true');
      startup.textContent = 'Preparando o chat…';
      startup.hidden = false;
      productButtons.forEach(button => { button.disabled = true; });
      let shown = false;
      const showWhenReady = () => {
        if (shown || boundChatDocument !== doc || !theme.sheet || !doc.defaultView?.OmascoteGuidedMascot?.testFormInstalled) return;
        shown = true;
        deliveries.mount(doc);
        engine.setAttribute('aria-busy', 'false');
        startup.hidden = true;
        productButtons.forEach(button => { button.disabled = false; });
        doc.defaultView.dispatchEvent(new doc.defaultView.Event('omascote:teste-ready'));
      };
      const loadFailed = () => {
        if (boundChatDocument === doc) startup.textContent = 'Não foi possível abrir o chat. Atualize a página para tentar de novo.';
      };
      for (const resource of [theme, skin]) {
        resource.addEventListener('load', showWhenReady, { once: true });
        resource.addEventListener('error', loadFailed, { once: true });
      }
      showWhenReady();
    }
    doc.defaultView.dispatchEvent(new doc.defaultView.Event('omascote:teste-format'));
  }

  function showVersions(open) {
    if (open) closeModelOptions(true);
    variants.hidden = !open;
    engine.inert = open || !modelOptions.hidden;
    nextMatch.setAttribute('aria-expanded', String(open));
    if (open) variants.querySelector('[data-close-versions]').focus();
  }

  function closeModelOptions(cancel = false) {
    const onCancel = cancelModelSelection;
    cancelModelSelection = undefined;
    modelOptions.hidden = true;
    modelList.replaceChildren();
    engine.inert = !variants.hidden;
    if (cancel) onCancel?.();
  }

  function chooseModel(title, choices, select, onCancel) {
    if (!choices.length) return false;
    showVersions(false);
    closeModelOptions(true);
    cancelModelSelection = onCancel;
    modelTitle.textContent = title;
    choices.forEach(choice => {
      const button = document.createElement('button');
      const name = document.createElement('span');
      const price = document.createElement('strong');
      button.type = 'button';
      name.textContent = choice.name;
      price.textContent = choice.price;
      button.append(name, price);
      button.addEventListener('click', () => {
        if (select(choice.id) === false) {
          showNotice('Aguarde o atendimento atual.');
          return;
        }
        closeModelOptions();
        showNotice();
      });
      modelList.append(button);
    });
    engine.inert = true;
    modelOptions.hidden = false;
    modelList.querySelector('button').focus();
    return true;
  }

  function installModelChoices(app) {
    const mascotExamples = app.OmascoteMascotExamples;
    const crestExamples = app.OmascoteEscudoExamples;
    function open(product, title, choices, receive, onCancel) {
      if (typeof receive !== 'function') return false;
      const select = id => {
        if (receive(id) === false) return false;
        app.OmascoteCampaign?.track('modelo', { produto: product, formato: id === 'image' ? 'imagem' : 'video', versao: id });
        return true;
      };
      if (format === 'image') {
        // The live storefront sets its pending state before handling the choice.
        queueMicrotask(() => select('image'));
        return true;
      }
      return chooseModel(title, choices, select, onCancel);
    }
    if (mascotExamples) {
      app.OmascoteMascotExamples = Object.freeze({
        ...mascotExamples,
        open(receive, settings) {
          const choices = mascotExamples.options.filter(item => item.orderEnabled).map(item => ({
            id: item.id, name: item.name, price: money.format(item.price)
          }));
          return open('mascote_uniforme', 'Mascote · Imagem + vídeo', choices, receive, settings?.onCancel);
        },
        close() {
          closeModelOptions();
          mascotExamples.close();
        }
      });
    }
    if (crestExamples) {
      app.OmascoteEscudoExamples = Object.freeze({
        open(receive) {
          const choices = [...app.document.querySelectorAll('#escudo3dExamples [data-delivery-choice]')]
            .filter(button => button.dataset.deliveryChoice !== 'image').map(button => {
              const card = button.closest('article');
              return {
                id: button.dataset.deliveryChoice,
                name: 'Vídeo de ' + card.querySelector('h3').textContent.trim(),
                price: card.querySelector('.escudoExamples__price').textContent.trim()
              };
            });
          return open('escudo3d', 'Escudo 3D · Imagem + vídeo', choices, receive);
        }
      });
    }
  }

  function showNative(open) {
    nativeApp.document.body.classList.toggle('teste-native', open);
    back.hidden = !open;
  }

  function openChat() {
    showNative(false);
    nativeApp.abrirAtendimentoIntegrado();
  }

  function openProduct(button, photoMode = '', announcement = '') {
    if (!nativeApp) {
      showNotice('Aguarde o chat carregar.');
      return false;
    }
    closeModelOptions(true);
    showVersions(false);
    openChat();
    requestedPhotoMode = photoMode;
    requestedAnnouncement = announcement;
    syncChat();
    const product = button.dataset.product;
    if (!nativeApp.OmascoteVitrine.openProduct(button, product)) {
      showNotice('Aguarde o atendimento atual antes de trocar de produto.');
      return false;
    }
    selectedProduct = product;
    productButtons.forEach(item => item.setAttribute('aria-pressed', String(item === button)));
    showNotice();
    return true;
  }

  function openAction(action) {
    closeModelOptions(true);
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
    if (!pending && process.startedAt === null) process.startedAt = Date.now();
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
    generation.hidden = complete;
    if (complete || failed) {
      clearInterval(process.tick);
    }
  }

  function showGeneration(result, mode) {
    if (!result?.ok || !result.orders?.length) return;
    const orders = deliveries.track(result.orders, mode);
    if (!orders.length) return;
    clearInterval(activeGeneration?.tick);
    const count = mode === 'image_video' ? 4 : 1;
    const bars = Array.from({ length: count }, (_, index) => {
      const bar = document.createElement('progress');
      bar.max = secondsPerBar;
      bar.value = 0;
      bar.setAttribute('aria-label', count === 1 ? 'Progresso estimado da imagem' : 'Etapa estimada ' + (index + 1) + ' de 4');
      return bar;
    });
    generationBars.replaceChildren(...bars);
    const process = {
      bars,
      orders,
      mode,
      startedAt: orders.some(order => order.paymentPending) ? null : Date.now()
    };
    activeGeneration = process;
    process.tick = setInterval(() => updateGeneration(process), 100);
    updateGeneration(process);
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
    install(doc, 'theme', '/app-teste/engine.css?v=16');
    install(doc, 'order-guard', '/app-teste/order-guard.js?v=7');
    deliveries.connect(app);
    installModelChoices(app);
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
      const product = gallery.dataset.productId;
      const picker = gallery.querySelector('[data-first-art-version]');
      const choice = product === 'proximo_jogo' ? matchVersion[requestedPhotoMode] :
        product === 'contratacao' ? announcementVersion[requestedAnnouncement] : '';
      if (picker && choice && picker.querySelector('option[value="' + choice + '"]')) {
        gallery.dataset.testeFixedVersion = '';
        picker.value = choice;
        picker.dispatchEvent(new app.Event('change', { bubbles: true }));
      }
      if (product === 'proximo_jogo') requestedPhotoMode = '';
      if (product === 'contratacao') requestedAnnouncement = '';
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
    let resultDocument;
    const listenForResults = () => {
      syncChat();
      if (!chatFrame.contentDocument?.getElementById('root') || resultDocument === chatFrame.contentDocument) return;
      resultDocument = chatFrame.contentDocument;
      chatFrame.contentWindow.addEventListener('omascote:teste-select-image', () => {
        formatButtons.find(button => button.dataset.format === 'image')?.click();
      });
      chatFrame.contentWindow.addEventListener('omascote:teste-open-list-product', event => {
        const shortcut = productButtons.find(button => button.dataset.product === event.detail);
        if (shortcut) {
          shortcut.click();
          return;
        }
        const button = document.createElement('button');
        button.dataset.product = event.detail;
        openProduct(button);
      });
      chatFrame.contentWindow.addEventListener('omascote:teste-match-consumed', () => { requestedPhotoMode = ''; });
      chatFrame.contentWindow.addEventListener('omascote:teste-announcement-consumed', () => { requestedAnnouncement = ''; });
      chatFrame.contentWindow.addEventListener('omascote:teste-open-announcement', event => {
        const button = document.createElement('button');
        button.dataset.product = 'contratacao';
        if (openProduct(button, '', event.detail)) event.preventDefault();
      });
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
  }

  formatButtons.forEach(button => {
    button.addEventListener('click', () => {
      if (format !== button.dataset.format) closeModelOptions(true);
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
  document.querySelector('[data-close-models]').addEventListener('click', () => {
    closeModelOptions(true);
    engine.focus();
  });
  modelOptions.addEventListener('keydown', event => {
    if (event.key === 'Escape') modelOptions.querySelector('[data-close-models]').click();
  });
  document.querySelectorAll('[data-action]').forEach(button => {
    button.addEventListener('click', () => openAction(button.dataset.action));
  });
  back.addEventListener('click', openChat);
  engine.addEventListener('load', connect);
  if (engine.contentDocument?.readyState === 'complete' && engine.contentDocument.getElementById('integratedChatFrame')) connect();
})();
