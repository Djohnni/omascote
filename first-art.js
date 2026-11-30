(() => {
  'use strict';
  if (document.body.dataset.page !== 'home' || document.body.dataset.vitrine !== 'true') return;

  const startButton = document.getElementById('firstArtStart');
  const catalog = document.getElementById('firstArtCatalog');
  const question = document.getElementById('firstArtTitle');
  const products = catalog.querySelector('.firstArtProducts');
  const status = catalog.querySelector('[data-first-art-status]');
  const retry = catalog.querySelector('[data-first-art-retry]');
  const catalogReplay = catalog.querySelector('[data-first-art-replay]');
  const login = document.getElementById('authVisitanteModal');
  const loginReplay = login.querySelector('[data-first-art-login-replay]');
  const guide = document.getElementById('firstArtGuide');
  const instruction = guide.querySelector('p');
  const frame = document.getElementById('integratedChatFrame');
  const accountToken = () => localStorage.getItem('omascote_token');
  const names = [
    ['mascote_uniforme', 'Mascote do Time'], ['escudo3d', 'Escudo 3D'],
    ['proximo_jogo', 'Próximo Jogo'], ['resultado', 'Resultado do Jogo'],
    ['jogador_escudo', 'Jogador + Escudo'], ['contratacao', 'Contratação ou Renovação'],
    ['escalacao', 'Escalação'], ['patrocinador', 'Patrocinadores']
  ];
  const galleryNames = {
    mascote_uniforme:'do Mascote do Time', escudo3d:'do Escudo 3D',
    proximo_jogo:'de Próximo Jogo', resultado:'de Resultado do Jogo',
    jogador_escudo:'de Jogador com Escudo', contratacao:'de Contratação ou Renovação',
    escalacao:'de Escalação', patrocinador:'de Patrocinadores'
  };
  const phrases = {
    login: 'Faça o login com Gmail e ganhe duas artes grátis.',
    'choose-v2': question.textContent,
    'mascot-start': 'Agora, digite o nome do animal que você quer transformar em mascote.',
    click: 'Clique aqui.',
    'image-v2': 'Para usar sua arte grátis, escolha somente imagem.',
    fill: 'Preencha o campo destacado.',
    option: 'Escolha uma opção.',
    upload: 'Clique aqui e envie o arquivo pedido.',
    next: 'Clique em continuar.',
    send: 'Confira os dados e clique em enviar pedido quando estiver pronto.',
    orders: 'Acompanhe sua arte em Meus pedidos.'
  };
  const media = '/media/primeira-arte/';
  const audioBuffers = new Map();
  let audioContext;
  let audioQueue = [];
  let currentAudio = null;
  let audioSource = null;
  let waitingForGoogle = false;
  let hasFreeImage = false;
  let product = '';
  let highlighted = null;
  let cue = '';
  let cueLocation = '';
  let seenInputs = new WeakSet();
  let scheduled = false;

  function unlockAudio() {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    audioContext ??= new Context();
    if (audioContext.state !== 'running') void audioContext.resume().catch(() => {});
  }

  function stopAudio() {
    audioQueue = [];
    currentAudio = null;
    audioSource?.stop();
    audioSource = null;
  }

  function getAudio(key) {
    if (!audioBuffers.has(key)) {
      const decoded = fetch(media + key + '.mp3').then(response => {
        if (!response.ok) throw new Error('Áudio indisponível.');
        return response.arrayBuffer();
      }).then(buffer => audioContext.decodeAudioData(buffer));
      audioBuffers.set(key, decoded);
      void decoded.catch(() => audioBuffers.delete(key));
    }
    return audioBuffers.get(key);
  }

  async function playNext() {
    if (currentAudio || !audioContext || !audioQueue.length) return;
    const clip = audioQueue.shift();
    currentAudio = clip;
    const finish = () => {
      if (currentAudio !== clip) return;
      currentAudio = null;
      audioSource = null;
      void playNext();
    };
    try {
      const buffer = await getAudio(clip.key);
      if (currentAudio !== clip) return;
      const source = audioContext.createBufferSource();
      source.buffer = buffer;
      source.connect(audioContext.destination);
      source.addEventListener('ended', finish, {once:true});
      audioSource = source;
      source.start();
    } catch {
      finish();
    }
  }

  function play(key, {replay = false} = {}) {
    if (!key) return;
    if (replay) {
      unlockAudio();
      stopAudio();
    }
    // Keep the question, the gallery introduction and the start of the mascot form in order,
    // even when someone clicks ahead while a sentence is still playing.
    audioQueue = audioQueue.filter(clip => clip.keepWhenAdvancing);
    audioQueue.push({key, keepWhenAdvancing:key === 'choose-v2' || key === 'mascot-start' || key.startsWith('gallery-')});
    void playNext();
    if (audioContext) void getAudio(key).catch(() => {});
  }

  function showCatalog(message = '') {
    status.textContent = message;
    status.hidden = !message;
    retry.hidden = !message;
    products.hidden = Boolean(message);
    catalogReplay.hidden = Boolean(message);
    if (!catalog.open) catalog.showModal();
    (message ? retry : question).focus();
    if (!message) play('choose-v2');
  }

  function openGoogle() {
    waitingForGoogle = true;
    window.fecharAtendimentoIntegrado();
    window.abrirLoginVisitanteModal({firstArt:true});
    loginReplay.hidden = false;
    play('login');
  }

  async function checkAccount(request, expectedToken, justSignedIn) {
    startButton.disabled = true;
    startButton.setAttribute('aria-busy', 'true');
    try {
      const account = await request;
      if (!accountToken()) {
        openGoogle();
        return;
      }
      if (expectedToken !== accountToken() || !account?.ok) {
        showCatalog('Não foi possível conferir as artes grátis da sua conta agora.');
        return;
      }
      const bonus = account.testerImageBonus;
      if (bonus?.granted === true && bonus.active === true) {
        hasFreeImage = Number(bonus.remaining) > 0;
        showCatalog();
      } else if (justSignedIn) {
        showCatalog('Entre com um endereço @gmail.com para ativar suas duas artes grátis.');
      } else {
        openGoogle();
      }
    } catch {
      showCatalog('Não foi possível conferir as artes grátis da sua conta agora.');
    } finally {
      startButton.disabled = false;
      startButton.removeAttribute('aria-busy');
    }
  }

  function start() {
    if (startButton.disabled || waitingForGoogle) return;
    unlockAudio();
    stopProduct();
    stopAudio();
    if (catalog.open) catalog.close();
    const currentToken = accountToken();
    if (currentToken) void checkAccount(window.refreshMe(), currentToken, false);
    else openGoogle();
  }

  function resumeAfterGoogle(request) {
    if (!waitingForGoogle) return;
    waitingForGoogle = false;
    loginReplay.hidden = true;
    stopAudio();
    void checkAccount(request, accountToken(), true);
  }

  function pointTo(key, target = null, text = phrases[key]) {
    if (!target && !text) return;
    if (highlighted !== target) {
      highlighted?.removeAttribute('data-first-art-target');
      highlighted = target;
      target?.setAttribute('data-first-art-target', '');
    }
    guide.hidden = false;
    if (instruction.textContent !== text) instruction.textContent = text;
    const step = target?.closest('[data-step]')?.dataset.step || '';
    const field = target?.closest('[data-field]')?.dataset.field || '';
    const location = step + '/' + field;
    if (cue !== key || cueLocation !== location) {
      cue = key;
      cueLocation = location;
      play(key);
    }
  }

  function stopProduct() {
    if (!product) return;
    product = '';
    cue = '';
    highlighted?.removeAttribute('data-first-art-target');
    highlighted = null;
    guide.hidden = true;
    stopAudio();
  }

  const visible = element => element?.getClientRects().length && !element.closest('[hidden]');
  const firstVisible = (root, selector) => [...(root?.querySelectorAll(selector) || [])].find(visible);
  const fieldInput = 'input:not([type="hidden"],[type="file"],[disabled]), textarea:not([disabled]), select:not([disabled]), [role="combobox"]:not([disabled])';

  function nextField(form) {
    for (const field of form.querySelectorAll('.guided-field')) {
      if (!visible(field)) continue;
      const upload = firstVisible(field, '.upload-button');
      if (upload && !field.querySelector('.lab-thumbnails img')) {
        return ['upload', upload];
      }
      const inputs = [...field.querySelectorAll(fieldInput)].filter(visible);
      const target = inputs.find(input => {
        if (seenInputs.has(input)) return false;
        if (input.type === 'radio' || input.type === 'checkbox') return !inputs.some(option => option.checked);
        if (input.matches('[role="combobox"]')) return !input.querySelector('[data-selected]');
        return !input.value?.trim();
      });
      if (target) {
        const isChoice = target.matches('select, input[type="radio"], input[type="checkbox"], [role="combobox"]');
        return [isChoice ? 'option' : 'fill', isChoice && target.labels?.[0] || target];
      }
    }
    return [];
  }

  function refreshGuide() {
    scheduled = false;
    if (!product) return;
    const gallerySelectors = {
      mascote_uniforme:'#mascotVideoExamples [data-mascot-choice="image"]',
      escudo3d:'#escudo3dExamples [data-delivery-choice="image"]'
    };
    const gallery = firstVisible(document, gallerySelectors[product] ||
      '#futebolVideoExamples[data-product-id="' + product + '"] [data-first-art-image-choice]');
    if (gallery) {
      const openingGallery = !highlighted?.closest('#mascotVideoExamples, #escudo3dExamples, #futebolVideoExamples');
      pointTo('gallery-' + product, gallery, 'Aqui estão as imagens e os vídeos ' + galleryNames[product] + '.');
      if (openingGallery) requestAnimationFrame(() => requestAnimationFrame(() => {
        if (highlighted !== gallery || !visible(gallery)) return;
        const bounds = gallery.getBoundingClientRect();
        if (bounds.top < 0 || bounds.bottom > window.innerHeight) {
          gallery.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
        }
      }));
      return;
    }
    const doc = frame.contentDocument;
    const replace = [...(doc?.querySelectorAll('[role="dialog"] button, [role="alertdialog"] button') || [])]
      .find(button => visible(button) && button.textContent.trim() === 'Trocar de atendimento');
    if (replace) {
      pointTo('click', replace, 'Clique aqui para abrir a arte escolhida.');
      return;
    }
    const form = firstVisible(doc, '.lab-form[data-first-art-product="' + product + '"]');
    if (form) {
      const primary = firstVisible(form, '.guided-primary:not([disabled])');
      const chooseImage = firstVisible(form, '.guided-delivery input[value="image"]:not(:checked,[disabled])');
      const fields = form.dataset.stageKey === 'optional' ? [] : nextField(form);
      if (fields.length && form.querySelector('.guided-fields:not([disabled])')) {
        const [key, control] = fields;
        pointTo(control.closest('[data-field="mascot_animal"]') ? 'mascot-start' : key, control);
        return;
      }
      if (hasFreeImage && chooseImage) {
        pointTo('image-v2', chooseImage.labels[0] || chooseImage);
        return;
      }
      if (primary) {
        const submit = primary.textContent.includes('Enviar pedido');
        pointTo(submit ? 'send' : 'next', primary);
        return;
      }
    }
    const outcome = firstVisible(doc, '.is-product-outcome .lab-post-order-actions');
    if (outcome) pointTo('orders', firstVisible(outcome, '.lab-orders-action'));
  }

  function scheduleGuide() {
    if (!product || scheduled) return;
    scheduled = true;
    requestAnimationFrame(refreshGuide);
  }

  const frameObserver = new MutationObserver(scheduleGuide);
  function bindFrame() {
    frameObserver.disconnect();
    const doc = frame.contentDocument;
    if (!doc?.body) return;
    frameObserver.observe(doc.body, {subtree:true, childList:true, attributes:true,
      attributeFilter:['disabled','hidden','data-step','data-stage-key']});
    doc.addEventListener('click', () => {
      if (product) unlockAudio();
      scheduleGuide();
    }, true);
    doc.addEventListener('change', event => {
      const field = event.target.closest?.('.guided-field');
      if (field && !event.target.matches('input[type="file"]')) seenInputs.add(event.target);
      scheduleGuide();
    });
    scheduleGuide();
  }

  function chooseProduct(button, productId) {
    unlockAudio();
    stopProduct();
    product = productId;
    seenInputs = new WeakSet();
    if (!window.OmascoteVitrine?.openProduct(button, productId)) {
      stopProduct();
      showCatalog('Aguarde o atendimento carregar e tente novamente.');
      return;
    }
    catalog.close();
    scheduleGuide();
  }

  for (const [id, name] of names) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = name;
    button.addEventListener('click', () => chooseProduct(button, id));
    products.append(button);
  }
  startButton.addEventListener('click', start);
  retry.addEventListener('click', start);
  catalogReplay.addEventListener('click', () => play('choose-v2', {replay:true}));
  loginReplay.addEventListener('click', () => play('login', {replay:true}));
  guide.querySelector('[data-first-art-replay]').addEventListener('click', () => play(cue, {replay:true}));
  guide.querySelector('[data-first-art-stop]').addEventListener('click', stopProduct);
  catalog.addEventListener('cancel', stopAudio);
  catalog.querySelector('form').addEventListener('submit', stopAudio);
  new MutationObserver(() => {
    if (waitingForGoogle && !login.classList.contains('open')) {
      waitingForGoogle = false;
      loginReplay.hidden = true;
      stopAudio();
      startButton.focus();
    }
  }).observe(login, {attributes:true, attributeFilter:['class']});
  new MutationObserver(scheduleGuide).observe(document.querySelector('.wrap:has(#firstArtStart)'), {
    childList:true, subtree:true, attributes:true, attributeFilter:['hidden']
  });
  frame.addEventListener('load', bindFrame);
  bindFrame();
  window.addEventListener('focus', () => { if (currentAudio) unlockAudio(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && currentAudio) unlockAudio(); });
  document.addEventListener('click', event => {
    if (waitingForGoogle || product) unlockAudio();
    if (event.target.closest('#futebolVideoExamples .escudoExamples__close, #escudo3dExamples [data-close-examples]')) stopProduct();
  }, true);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && event.target.closest('#futebolVideoExamples, #escudo3dExamples')) stopProduct();
  });
  window.OmascoteFirstArt = Object.freeze({resumeAfterGoogle, stopProduct});

  const current = new URL(location.href);
  if (current.searchParams.get('primeira_arte') === '1' && !ia4RotaPublicaAtual()) {
    current.searchParams.delete('primeira_arte');
    current.searchParams.delete('cadastro');
    history.replaceState(history.state, '', current.pathname + current.search + current.hash);
    start();
  }
})();
