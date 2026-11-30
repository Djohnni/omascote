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
    review: 'Revise as informações da sua arte. Para corrigir uma resposta, toque em Editar ao lado dela.',
    edit: 'Altere a resposta destacada. Depois, volte à revisão para conferir.',
    optional: 'Os campos desta etapa são opcionais. Preencha apenas o que quiser incluir.',
    correction: 'Confira a mensagem na tela e corrija o campo indicado antes de continuar.',
    send: 'Confira os dados e clique em enviar pedido quando estiver pronto.',
    orders: 'Acompanhe sua arte em Meus pedidos.'
  };
  const fieldPhrases = {
    sport:'Escolha o esporte da sua arte.',
    other_sport:'Digite o nome da modalidade.',
    sport_context:'Descreva o local e os elementos que identificam esse esporte.',
    matchup:'Digite o nome dos dois times do confronto.',
    score:'Informe os dois times e o placar do jogo.',
    match_datetime:'Informe a data e o horário do jogo.',
    competition:'Digite o nome da competição.',
    venue:'Informe onde o jogo vai acontecer.',
    team_crest:'Adicione a imagem do escudo do seu time.',
    home_crest:'Adicione o escudo do time A.',
    away_crest:'Adicione o escudo do time B.',
    players:'Preencha os dados dos atletas nos campos desta etapa.',
    contract_players:'Informe o nome e a posição de cada atleta.',
    player_photos:'Envie as fotos na mesma ordem em que informou os atletas.',
    sponsor_logos:'Adicione os logotipos dos patrocinadores.',
    title:'Digite o título que vai aparecer na arte.',
    headline:'Digite o texto que você quer incluir na arte.',
    mascot_description:'Descreva o animal ou personagem que você quer usar como mascote.',
    photo_mode:'Escolha se a arte vai usar mascote, foto de jogador, foto do time ou somente os escudos.',
    match_photo:'Adicione a imagem que vai aparecer na arte.',
    shirt:'Adicione a imagem da camiseta do time.',
    team_photo:'Se quiser incluir a foto do time, envie a imagem aqui.',
    scorers:'Se quiser incluir os autores dos gols, informe os nomes aqui.'
  };
  const nextMatchIntro = 'Abaixo estão as imagens e os vídeos do Próximo Jogo. Se quiser uma versão com jogador, com o time ou somente com os escudos, clique em Trocar versão.';
  const nextMatchVersions = {
    mask:'Próximo Jogo com mascote selecionado.',
    person:'Próximo Jogo com foto do jogador selecionado.',
    team:'Próximo Jogo com foto do time selecionado.',
    bare:'Próximo Jogo somente com escudos selecionado.',
    desc:'Próximo Jogo com mascote por descrição selecionado.'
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
  let announcedGallery = null;
  let openingVersion = '';
  let versionChanged = false;

  function unlockAudio() {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    audioContext ??= new Context();
    if (audioContext.state !== 'running') void audioContext.resume().catch(() => {});
  }

  function stopCurrentAudio() {
    currentAudio = null;
    audioSource?.stop();
    audioSource = null;
  }

  function stopAudio() {
    audioQueue = [];
    stopCurrentAudio();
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
    const isVariant = key.startsWith('variant-');
    audioQueue = audioQueue.filter(clip => clip.keepWhenAdvancing && !(isVariant && clip.key.startsWith('variant-')));
    if (isVariant && currentAudio?.key.startsWith('variant-') && currentAudio.key !== key) stopCurrentAudio();
    audioQueue.push({key, keepWhenAdvancing:isVariant || key === 'choose-v2' || key === 'mascot-start' || key.startsWith('gallery-')});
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
    if (!message) {
      window.OmascoteCampaign?.track('catalogo_guiado');
      play('choose-v2');
    }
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
    const variant = target?.matches('[data-first-art-version]') ? target.value : '';
    const location = step + '/' + field + '/' + variant;
    if (cue !== key || cueLocation !== location) {
      const editVoice = ['edit','correction'];
      if (cue !== key && (editVoice.includes(cue) || editVoice.includes(key)) && currentAudio && !currentAudio.keepWhenAdvancing) {
        stopCurrentAudio();
      }
      cue = key;
      cueLocation = location;
      play(key);
    }
  }

  function stopProduct() {
    if (!product) return;
    product = '';
    cue = '';
    announcedGallery = null;
    highlighted?.removeAttribute('data-first-art-target');
    highlighted = null;
    guide.hidden = true;
    stopAudio();
  }

  const visible = element => element?.getClientRects().length && !element.closest('[hidden]');
  const firstVisible = (root, selector) => [...(root?.querySelectorAll(selector) || [])].find(visible);
  const fieldInput = 'input:not([type="hidden"],[type="file"],[disabled]), textarea:not([disabled]), select:not([disabled]), [role="combobox"]:not([disabled]), [role="radio"]:not([disabled])';
  const uploadControl = '.upload-button, .lab-mascot-shirt-add';
  const choiceControl = 'select, input[type="radio"], input[type="checkbox"], [role="combobox"], [role="radio"]';

  function nextField(form, fields) {
    for (const field of fields) {
      const key = field.dataset.field;
      if (key === 'photo_mode') {
        const mode = form.dataset.firstArtPhoto;
        const foto = ['Mascote','Jogador','Time'].includes(mode) &&
          firstVisible(field, 'label:has(input[aria-label="Adicionar foto: ' + mode + '"])');
        if (foto && !field.querySelector('.lab-thumbnails img')) return ['upload',foto,'match_photo'];
        continue;
      }
      if (field.dataset.firstArtRequired !== 'true') continue;
      const upload = firstVisible(field, uploadControl);
      if (upload && !field.querySelector('.lab-thumbnails img')) {
        return ['upload',upload,key];
      }
      const controls = [...field.querySelectorAll(fieldInput)].filter(visible);
      const inputs = key === 'players' && controls.some(input => input.required)
        ? controls.filter(input => input.required) : controls;
      const target = inputs.find(input => {
        if (seenInputs.has(input)) return false;
        if (input.matches('input[type="radio"], input[type="checkbox"], [role="radio"]')) {
          return !inputs.some(option => option.checked || option.getAttribute('aria-checked') === 'true');
        }
        if (input.matches('[role="combobox"]')) return !input.querySelector('[data-selected]');
        return !input.value?.trim();
      });
      if (target) {
        const isChoice = target.matches(choiceControl);
        return [isChoice ? 'option' : 'fill', isChoice && target.labels?.[0] || target,key];
      }
    }
    return [];
  }

  function guideField(key, control, fallback) {
    if (key === 'mascot_animal') {
      pointTo('mascot-start',control);
      return;
    }
    const voice = key === 'players' && product === 'contratacao' ? 'contract_players' :
      ['uniform_image','jersey_reference'].includes(key) ? 'shirt' : key;
    const text = fieldPhrases[voice];
    if (text) {
      pointTo('field-' + voice,control,text);
      return;
    }
    const label = control.closest('.guided-field')?.querySelector('.guided-label')?.textContent;
    pointTo(fallback,control,label ? phrases[fallback] + ' ' + label + '.' : phrases[fallback]);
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
      const section = gallery.closest('#mascotVideoExamples, #escudo3dExamples, #futebolVideoExamples');
      const version = section.querySelector('[data-first-art-version]');
      const openingGallery = announcedGallery !== section;
      const description = 'Aqui estão as imagens e os vídeos ' + galleryNames[product] + '.';
      if (openingGallery) {
        announcedGallery = section;
        openingVersion = version?.value || '';
        versionChanged = false;
      }
      if (version) {
        if (version.value !== openingVersion) versionChanged = true;
        const kind = section.dataset.versionKind;
        if (product === 'proximo_jogo' && !versionChanged) {
          pointTo('gallery-proximo-jogo-v2',version,nextMatchIntro);
        } else if (product === 'proximo_jogo' && nextMatchVersions[kind]) {
          pointTo(kind === 'mask' ? 'variant-mask-v2' : 'variant-' + kind,version,nextMatchVersions[kind]);
        } else {
          if (openingGallery && product !== 'proximo_jogo') play('gallery-' + product);
          const variation = version.selectedOptions[0]?.textContent || '';
          pointTo('variant-picker',version,
            'A versão selecionada é ' + variation + '. Toque em Trocar versão, acima da imagem, para mudar.');
        }
      } else {
        pointTo('gallery-' + product,gallery,description);
      }
      const firstControl = version || gallery;
      if (openingGallery && !version) requestAnimationFrame(() => requestAnimationFrame(() => {
        if (highlighted !== firstControl || !visible(firstControl)) return;
        const bounds = firstControl.getBoundingClientRect();
        if (bounds.top < 0 || bounds.bottom > window.innerHeight) {
          firstControl.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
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
      const fields = [...form.querySelectorAll('.guided-field')].filter(visible);
      const primary = firstVisible(form, '.guided-primary:not([disabled])');
      const error = firstVisible(form,'.guided-error, .mascot-video-pending');
      const focus = doc.activeElement;
      const focusField = focus?.closest('.guided-field');
      if (error) {
        pointTo('correction',focusField && form.contains(focusField) ? focus : error,phrases.correction + ' ' + error.textContent);
        return;
      }
      if (form.dataset.firstArtEditing) {
        const field = fields.find(item => item.dataset.field === form.dataset.firstArtEditing);
        const control = field?.contains(focus) ? focus : firstVisible(field, uploadControl + ', ' + fieldInput) || field;
        const name = field?.querySelector('[id^="guided-"]')?.textContent;
        pointTo('edit',control || primary,name ? 'Edite ' + name.toLocaleLowerCase('pt-BR') + '. Depois, toque em Voltar à revisão.' : phrases.edit);
        return;
      }
      const chooseImage = firstVisible(form, '.guided-delivery input[value="image"]:not(:checked,[disabled])');
      const [fallback, control, key] = nextField(form,fields);
      if (control && form.querySelector('.guided-fields:not([disabled])')) {
        guideField(key,control,fallback);
        return;
      }
      if (focusField && fields.includes(focusField) && focusField.dataset.firstArtRequired === 'false') {
        const fieldKey = focusField.dataset.field;
        guideField(fieldKey,focus,focus.matches(choiceControl) ? 'option' : focus.matches(uploadControl) ? 'upload' : 'fill');
        return;
      }
      if (hasFreeImage && chooseImage) {
        pointTo('image-v2', chooseImage.labels[0] || chooseImage);
        return;
      }
      const review = firstVisible(form,'.guided-review');
      if (review && focus !== primary) {
        const optional = fields.length > 0 && fields.every(field => field.dataset.firstArtRequired === 'false');
        pointTo(optional ? 'optional-review' : 'review',review,optional ? phrases.optional + ' ' + phrases.review : phrases.review);
        return;
      }
      if (form.dataset.stageKey === 'optional' && fields.length && focus !== primary) {
        pointTo('optional',fields[0]);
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
      attributeFilter:['disabled','hidden','aria-checked','data-step','data-stage-key','data-first-art-editing','data-first-art-photo']});
    doc.addEventListener('focusin',scheduleGuide);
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
  document.addEventListener('change',event => {
    if (event.target.matches('select[data-first-art-version]')) scheduleGuide();
  });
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
