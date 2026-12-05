(() => {
  'use strict';
  const engine = document.getElementById('engine');
  const screen = document.querySelector('.screen');
  const composerMount = document.getElementById('teste-chat-composer');
  const startup = document.getElementById('startup');
  const startupStatus = document.getElementById('startup-status');
  const startupRetry = document.getElementById('startup-retry');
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
  const creditButtons = document.querySelector('.credit-buttons');
  const imageCredit = creditButtons.querySelector('[data-credit="image"]');
  const videoCredit = creditButtons.querySelector('[data-credit="image_video"]');
  const creditPanel = document.getElementById('art-credit-panel');
  const creditPanelToggle = document.querySelector('[data-action="balance"]');
  const creditPackList = document.getElementById('art-credit-packs');
  const creditSummary = document.getElementById('art-credit-summary');
  const creditPaymentStatus = document.getElementById('art-credit-payment-status');
  const creditPackTabs = [...document.querySelectorAll('[data-credit-pack-kind]')];
  const login = document.querySelector('[data-action="login"]');
  const formatButtons = [...document.querySelectorAll('[data-format]')];
  const secondsPerBar = 50;
  const matchVersion = { Mascote: 'P1', Jogador: 'P2', Time: 'P3', 'Sem foto': 'P4' };
  const announcementVersion = { Contratado: 'C1', Renovado: 'C2' };
  const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const entry = new URLSearchParams(location.search);

  let nativeApp;
  let chatFrame;
  let boundChatDocument;
  let bindChatDocument;
  let startupPoll;
  let startupDeadline;
  let openedEntryAction = false;
  let format = 'image';
  let selectedProduct = '';
  let requestedPhotoMode = '';
  let requestedAnnouncement = '';
  let activeGeneration;
  let cancelModelSelection;
  let packKind = 'image';
  let buyingCreditPack = false;
  const deliveries = window.createTestDeliveries(() => {
    if (activeGeneration) updateGeneration(activeGeneration);
  });

  const viewport = window.visualViewport;
  if (viewport) {
    const fitViewport = () => {
      if (viewport.scale !== 1 || !viewport.height) return;
      screen.style.setProperty('--chat-viewport-height', `${viewport.height}px`);
      screen.style.setProperty('--chat-viewport-top', `${viewport.offsetTop}px`);
    };
    viewport.addEventListener('resize', fitViewport, { passive: true });
    viewport.addEventListener('scroll', fitViewport, { passive: true });
    window.addEventListener('pageshow', fitViewport);
    fitViewport();
  }

  function syncComposerVisibility() {
    composerMount.hidden = engine.inert || !back.hidden || engine.getAttribute('aria-busy') === 'true';
  }

  function trackComposerDialogs(doc) {
    const sync = () => {
      const store = engine.contentDocument;
      const chat = chatFrame?.contentDocument;
      if (doc !== store && doc !== chat) {
        observer.disconnect();
        return;
      }
      composerMount.inert = Boolean(store?.querySelector('.modalMask.open, dialog[open]') ||
        chat?.querySelector('[role="dialog"]:is([data-open], [aria-modal="true"])'));
    };
    const observer = new MutationObserver(sync);
    observer.observe(doc.body, { subtree: true, childList: true, attributes: true,
      attributeFilter: ['open', 'aria-hidden', 'aria-modal', 'data-open'] });
    sync();
  }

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

  function readyChatDocument() {
    const doc = chatFrame?.contentDocument;
    const view = doc?.defaultView;
    // The embedded chat enables history only after its conversation session is ready.
    const history = doc?.querySelector('#root .lab-conversation-bar > button');
    if (history && !history.disabled && view?.OmascoteGuidedMascot?.Form && view.OmascoteGuidedProducts) return doc;
    return null;
  }

  function stopStartupChecks() {
    clearInterval(startupPoll);
    clearTimeout(startupDeadline);
  }

  function showStartupError() {
    stopStartupChecks();
    startupStatus.textContent = 'Não foi possível abrir o chat. Tente de novo.';
    startupRetry.hidden = false;
  }

  function startStartupChecks() {
    stopStartupChecks();
    engine.setAttribute('aria-busy', 'true');
    syncComposerVisibility();
    startupStatus.textContent = 'Preparando o chat…';
    startup.hidden = false;
    startupRetry.hidden = true;
    productButtons.forEach(button => { button.disabled = true; });
    startupPoll = setInterval(checkStartup, 120);
    startupDeadline = setTimeout(showStartupError, 15000);
  }

  function syncChat(doc = readyChatDocument()) {
    if (nativeApp) nativeApp.document.body.dataset.testeFormat = format;
    if (!doc) return;
    doc.body.classList.add('teste-chat');
    doc.body.dataset.testeFormat = format;
    doc.body.dataset.testePhotoMode = requestedPhotoMode;
    doc.body.dataset.testeAnnouncement = requestedAnnouncement;
    const theme = install(doc, 'theme', '/app-teste/engine.css?v=37');
    const skin = install(doc, 'skin', '/app-teste/form.js?v=37');
    if (boundChatDocument !== doc) {
      boundChatDocument = doc;
      if (engine.getAttribute('aria-busy') !== 'true') startStartupChecks();
      trackComposerDialogs(doc);
      let shown = false;
      const showWhenReady = () => {
        if (shown || boundChatDocument !== doc || !theme.sheet || !doc.defaultView?.OmascoteGuidedMascot?.testFormInstalled) return;
        shown = true;
        deliveries.mount(doc);
        stopStartupChecks();
        engine.setAttribute('aria-busy', 'false');
        syncComposerVisibility();
        startup.hidden = true;
        productButtons.forEach(button => { button.disabled = false; });
        doc.defaultView.dispatchEvent(new doc.defaultView.Event('omascote:teste-ready'));
        openEntryAction(doc);
      };
      const loadFailed = () => {
        if (boundChatDocument === doc) showStartupError();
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
    syncComposerVisibility();
    nextMatch.setAttribute('aria-expanded', String(open));
    if (open) variants.querySelector('[data-close-versions]').focus();
  }

  function closeModelOptions(cancel = false) {
    const onCancel = cancelModelSelection;
    cancelModelSelection = undefined;
    modelOptions.hidden = true;
    modelList.replaceChildren();
    engine.inert = !variants.hidden;
    syncComposerVisibility();
    if (cancel) onCancel?.();
  }

  function chooseModel(title, choices, select, onCancel) {
    if (!choices.length) return false;
    showVersions(false);
    closeModelOptions(true);
    cancelModelSelection = onCancel;
    modelTitle.textContent = title;
    choices.forEach(choice => {
      const card = document.createElement('article');
      const button = document.createElement('button');
      const name = document.createElement('span');
      const price = document.createElement('strong');
      button.type = 'button';
      name.textContent = choice.name;
      price.textContent = nativeApp.omascotePrecoArteChat('video');
      button.append(name, price);
      button.addEventListener('click', () => {
        if (select(choice.id) === false) {
          showNotice('Aguarde o atendimento atual.');
          return;
        }
        closeModelOptions();
        showNotice();
      });
      card.append(button);
      if (choice.video) {
        const preview = document.createElement('video');
        preview.controls = true;
        preview.playsInline = true;
        preview.preload = 'none';
        preview.poster = choice.poster || '';
        preview.src = choice.video;
        preview.setAttribute('aria-label', 'Exemplo em vídeo · ' + choice.name);
        preview.addEventListener('play', () => {
          modelList.querySelectorAll('video').forEach(video => { if (video !== preview) video.pause(); });
        });
        card.prepend(preview);
      }
      modelList.append(card);
    });
    engine.inert = true;
    syncComposerVisibility();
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
            id: item.id, name: item.name, video: item.videoSrc, poster: item.posterSrc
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
              const preview = card.querySelector('video');
              return {
                id: button.dataset.deliveryChoice,
                name: 'Vídeo de ' + card.querySelector('h3').textContent.trim(),
                video: preview?.dataset.src, poster: preview?.dataset.poster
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
    syncComposerVisibility();
  }

  function hasAccountSession() {
    try { return Boolean(localStorage.getItem('omascote_token')); }
    catch { return false; }
  }

  function syncCredits() {
    const access = hasAccountSession();
    const account = nativeApp?.omascoteTesterAccount;
    const allowance = account?.tester_image_bonus;
    const free = access && allowance?.granted === true && allowance.active !== false
      ? Math.max(0, Number(allowance.remaining) || 0) : 0;
    const paid = access ? nativeApp?.omascoteSaldoPagoArtes?.() : null;
    const images = free + (Number(paid?.image) || 0);
    const videos = Number(paid?.video) || 0;
    const visitorBlocked = nativeApp?.omascoteOfertaVisitanteDisponivel?.() === false;
    bonus.hidden = access || visitorBlocked;
    creditButtons.hidden = access ? !account : !visitorBlocked;
    imageCredit.textContent = String(images);
    videoCredit.textContent = String(videos);
    imageCredit.setAttribute('aria-label', images === 1 ? '1 imagem disponível' : `${images} imagens disponíveis`);
    videoCredit.setAttribute('aria-label', videos === 1 ? '1 vídeo disponível' : `${videos} vídeos disponíveis`);
    creditSummary.textContent = `${images} ${images === 1 ? 'imagem' : 'imagens'} · ${videos} ${videos === 1 ? 'vídeo' : 'vídeos'}`;
  }

  function closeCreditPanel() {
    if (creditPanel.hidden) return;
    creditPanel.hidden = true;
    creditPanelToggle.setAttribute('aria-expanded', 'false');
    engine.inert = !variants.hidden || !modelOptions.hidden;
    syncComposerVisibility();
  }

  function creditPanelStatus(message = '') {
    creditPaymentStatus.textContent = message;
    creditPaymentStatus.hidden = !message;
  }

  async function showCreditPacks(kind) {
    packKind = kind;
    creditPackTabs.forEach(tab => tab.setAttribute('aria-pressed', String(tab.dataset.creditPackKind === packKind)));
    creditPackList.replaceChildren();
    creditPanelStatus('Carregando pacotes…');
    try {
      const catalog = await nativeApp.omascoteCarregarCatalogoArtes();
      if (creditPanel.hidden || packKind !== kind) return;
      creditPanelStatus();
      creditPackList.replaceChildren(...catalog.pacotes.filter(pack => pack.kind === kind).map(pack => {
        const button = document.createElement('button');
        const label = document.createElement('span');
        const price = document.createElement('strong');
        button.type = 'button';
        label.textContent = pack.quantity + ' ' + (kind === 'video'
          ? (pack.quantity === 1 ? 'vídeo' : 'vídeos')
          : (pack.quantity === 1 ? 'imagem' : 'imagens'));
        price.textContent = money.format(pack.cents / 100);
        button.append(label, price);
        button.addEventListener('click', async () => {
          if (buyingCreditPack) return;
          buyingCreditPack = true;
          button.disabled = true;
          creditPanelStatus('Gerando Pix…');
          try {
            const message = await nativeApp.omascoteComprarPacoteArte(pack.id);
            closeCreditPanel();
            showNotice(message);
          } catch (error) {
            if (error?.code === 'ART_CREDIT_ACCOUNT_REQUIRED') {
              openAction('login');
              showNotice(error.message);
            } else creditPanelStatus(error?.message || 'Não foi possível gerar o Pix. Tente novamente.');
          } finally {
            buyingCreditPack = false;
            button.disabled = false;
          }
        });
        return button;
      }));
    } catch {
      if (!creditPanel.hidden) creditPanelStatus('Pacotes indisponíveis. Toque em Imagens ou Vídeos para tentar de novo.');
    }
  }

  function openChat() {
    if (!back.hidden) nativeApp.definirMenuContaAberto?.(false);
    showNative(false);
    nativeApp.abrirAtendimentoIntegrado();
  }

  function visitorHasAccess() {
    const account = nativeApp?.omascoteTesterAccount;
    return Boolean(localStorage.getItem('ia4tube_conta_auto_pendente') === '1' &&
      account?.tester_image_bonus?.campaignId === 'chat-visitor');
  }

  async function openVisitorOffer() {
    openChat();
    if (format !== 'image') formatButtons.find(button => button.dataset.format === 'image')?.click();
    bonus.disabled = true;
    try {
      if (!hasAccountSession() && (await nativeApp.omascoteVerificarOfertaVisitante()) === false) {
        showNotice('Escolha a imagem para ver o preço.');
        return;
      }
      const summary = await nativeApp.omascotePrepararArtesVisitante();
      showNotice(summary.remaining
        ? 'Escolha a imagem que você quer criar.'
        : 'Você já usou as 3 artes grátis deste navegador.');
    } catch (error) {
      showNotice(error.message || 'Não foi possível liberar suas artes grátis agora. Tente novamente.');
    } finally {
      bonus.disabled = false;
    }
  }

  function selectProduct(product, seed) {
    closeCreditPanel();
    const view = chatFrame?.contentWindow;
    if (!nativeApp || !view) return showNotice('Aguarde o chat carregar.');
    closeModelOptions(true);
    showVersions(false);
    openChat();
    const event = new view.CustomEvent('omascote:teste-open-list-product', {
      detail: { product, seed }, cancelable: true
    });
    if (view.dispatchEvent(event)) showNotice('Aguarde o chat carregar.');
  }

  function openAction(action) {
    closeCreditPanel();
    closeModelOptions(true);
    showVersions(false);
    if (!nativeApp) return showNotice('Aguarde o chat carregar.');
    showNotice();
    if (action === 'login' && (!hasAccountSession() || visitorHasAccess() ||
        localStorage.getItem('ia4tube_conta_auto_pendente') === '1')) {
      openChat();
      nativeApp.abrirCadastroVisitanteModal({ entradaChat:true });
    } else if (action === 'balance') {
      openChat();
      creditPanel.hidden = false;
      creditPanelToggle.setAttribute('aria-expanded', 'true');
      engine.inert = true;
      syncComposerVisibility();
      creditPanel.querySelector('[data-close-credit-panel]').focus();
      void showCreditPacks(format === 'image_video' ? 'video' : 'image');
    } else if (action === 'orders' || action === 'login') {
      showNative(true);
      nativeApp.document.body.classList.remove('vitrineGuidedActive');
      nativeApp.definirMenuContaAberto?.(false);
      if (action === 'orders') nativeApp.abrirPedidosPeloAtendimento();
      else {
        nativeApp.abrirMinhaContaPeloAtendimento();
      }
    } else if (action === 'bonus') {
      nativeApp.OmascoteCampaign?.action('oferta');
      nativeApp.OmascoteCampaign?.track('oferta');
      void openVisitorOffer();
    } else {
      openChat();
      if (!hasAccountSession() || visitorHasAccess()) void openVisitorOffer();
      else nativeApp.document.getElementById('firstArtStart')?.click();
    }
  }

  function openEntryAction(doc) {
    if (openedEntryAction) return;
    openedEntryAction = true;
    if (entry.get('entrar') === '1') {
      openAction('login');
      return;
    }
    if (entry.get('primeira_arte') === '1') {
      openAction('help');
      return;
    }
    if (entry.get('cadastro') === 'google' && !bonus.hidden) {
      openAction('bonus');
      return;
    }
    const product = entry.get('produto')?.trim().toLowerCase();
    if (!product || !/^[a-z0-9_-]{1,64}$/.test(product)) return;
    const playerProduct = product === 'proximo_jogo_jogador' || product === 'resultado_jogo_jogador';
    const chosen = product === 'proximo_jogo_jogador' ? 'proximo_jogo' :
      product === 'resultado_jogo_jogador' ? 'resultado' : product;
    if (doc.defaultView.OmascoteTestCatalog?.supports(chosen)) {
      selectProduct(chosen, playerProduct ? { photo_mode: 'Jogador' } : undefined);
    } else {
      location.replace('/app2' + location.search + location.hash);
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
    generationBars.hidden = pending;
    const message = failed ? 'O pedido precisa de atenção' :
      complete ? 'Arte pronta' :
      pending ? 'Aguardando confirmação do Pix' :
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
    const frame = doc?.getElementById('integratedChatFrame');
    if (!frame || !app?.OmascoteVitrine || !app.abrirAtendimentoIntegrado) return;
    if (nativeApp === app && doc.body.classList.contains('teste-engine')) return;
    nativeApp = app;
    chatFrame = frame;
    trackComposerDialogs(doc);
    doc.body.classList.add('teste-engine');
    install(doc, 'theme', '/app-teste/engine.css?v=37');
    install(doc, 'order-guard', '/app-teste/order-guard.js?v=7');
    deliveries.connect(app);
    installModelChoices(app);
    app.addEventListener('omascote:tester-bonus', syncCredits);
    app.addEventListener('omascote:visitor-offer', syncCredits);
    if (!hasAccountSession()) void app.omascoteVerificarOfertaVisitante();
    syncCredits();
    bonus.disabled = false;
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
    const orders = new Map();
    app.addEventListener('message', event => {
      if (event.source !== chatFrame.contentWindow || event.origin !== location.origin) return;
      if (event.data?.type === 'omascote-chat:visual-ready' && event.data.ready === true) bindChatDocument?.();
      if (event.data?.type === 'omascote-chat:create-order' || event.data?.type === 'omascote-chat:create-order-batch') {
        const values = event.data.draft?.values || event.data.items?.[0]?.draft?.values;
        orders.set(event.data.requestId, values?.delivery_mode === 'image_video' ? 'image_video' : 'image');
      }
      if (['omascote-chat:open-account', 'omascote-chat:open-orders'].includes(event.data?.type)) showNative(true);
      if (event.data?.type === 'omascote-chat:guided-home') openChat();
      if (event.data?.type === 'omascote-chat:visual-result') showNotice(event.data.ok ? '' : event.data.error);
    });
    let resultDocument;
    bindChatDocument = () => {
      if (chatFrame !== frame) return;
      const doc = readyChatDocument();
      if (!doc || resultDocument === doc) return;
      resultDocument = doc;
      syncChat(doc);
      chatFrame.contentWindow.addEventListener('omascote:teste-select-image', () => {
        formatButtons.find(button => button.dataset.format === 'image')?.click();
      });
      chatFrame.contentWindow.addEventListener('omascote:teste-product-opened', event => {
        const { product, values } = event.detail;
        requestedPhotoMode = format === 'image_video' && product === 'proximo_jogo' ? values.photo_mode : '';
        requestedAnnouncement = format === 'image_video' && product === 'contratacao' ? values.announcement || '' : '';
        selectedProduct = product;
        productButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.product === product)));
        nativeApp.OmascoteCampaign?.track('produto', { produto: product, alvo: 'ajuda' });
        showNotice();
        syncChat();
      });
      chatFrame.contentWindow.addEventListener('omascote:teste-match-consumed', () => { requestedPhotoMode = ''; });
      chatFrame.contentWindow.addEventListener('omascote:teste-announcement-consumed', () => { requestedAnnouncement = ''; });
      chatFrame.contentWindow.addEventListener('message', event => {
        if (event.source !== app || event.origin !== location.origin || event.data?.type !== 'omascote-chat:order-result') return;
        const mode = orders.get(event.data.requestId);
        orders.delete(event.data.requestId);
        if (mode) showGeneration(event.data.result, mode);
      });
    };
    frame.addEventListener('load', bindChatDocument);
    openChat();
  }

  function checkStartup() {
    connect();
    bindChatDocument?.();
  }

  formatButtons.forEach(button => {
    button.addEventListener('click', () => {
      closeCreditPanel();
      if (format !== button.dataset.format) closeModelOptions(true);
      format = button.dataset.format;
      formatButtons.forEach(item => item.setAttribute('aria-pressed', String(item === button)));
      syncChat();
    });
  });
  creditButtons.querySelectorAll('[data-credit]').forEach(button => {
    button.addEventListener('click', () => {
      if (!nativeApp) return;
      openChat();
      formatButtons.find(formatButton => formatButton.dataset.format === button.dataset.credit)?.click();
      if (hasAccountSession()) void nativeApp.refreshMe();
    });
  });
  productButtons.forEach(button => {
    button.addEventListener('click', () => {
      closeCreditPanel();
      if (button === nextMatch) showVersions(variants.hidden);
      else selectProduct(button.dataset.product);
    });
  });
  creditPackTabs.forEach(tab => tab.addEventListener('click', () => {
    if (!buyingCreditPack) void showCreditPacks(tab.dataset.creditPackKind);
  }));
  creditPanel.querySelector('[data-close-credit-panel]').addEventListener('click', () => {
    closeCreditPanel();
    creditPanelToggle.focus();
  });
  creditPanel.addEventListener('keydown', event => {
    if (event.key === 'Escape') creditPanel.querySelector('[data-close-credit-panel]').click();
  });
  document.querySelectorAll('[data-match-style]').forEach(button => {
    button.addEventListener('click', () => selectProduct('proximo_jogo', { photo_mode: button.dataset.matchStyle }));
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
  const syncLogin = () => {
    if (!login) return;
    const label = hasAccountSession() && localStorage.getItem('ia4tube_conta_auto_pendente') !== '1' ? 'Minha conta' : 'Entrar';
    login.setAttribute('aria-label', label);
    login.title = label;
    login.querySelector('span').hidden = label !== 'Entrar';
  };
  window.addEventListener('storage', event => {
    if (!event.key || event.key === 'omascote_token' || event.key === 'ia4tube_conta_auto_pendente') {
      syncLogin();
      syncCredits();
      if (event.key === 'omascote_token' && !event.newValue && nativeApp) void nativeApp.omascoteVerificarOfertaVisitante(true);
    }
  });
  window.addEventListener('omascote:visitor-access', () => {
    syncLogin();
    syncCredits();
  });
  syncLogin();
  syncCredits();
  back.addEventListener('click', openChat);
  startupRetry.addEventListener('click', () => location.reload());
  engine.addEventListener('load', checkStartup);
  // The embedded page can be ready while unrelated resources still prevent its load event.
  startStartupChecks();
  const engineUrl = new URL(engine.dataset.src, location.origin);
  if (document.referrer.startsWith('android-app://') || entry.get('omascote_app') === '1' || entry.get('modo_app') === '1') {
    engineUrl.searchParams.set('omascote_app', '1');
  }
  for (const [key, value] of entry) {
    if (['oa_j', 'fbclid', 'gclid'].includes(key) || /^utm_[a-z_]+$/.test(key)) engineUrl.searchParams.set(key, value);
  }
  engine.src = engineUrl.href;
  checkStartup();
})();
