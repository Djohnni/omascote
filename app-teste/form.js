/* Only the test frame replaces the form presentation. The original chat still owns
   its draft, input handlers, uploads, validation, checkout and order submission. */
(() => {
  'use strict';
  const mascot = window.OmascoteGuidedMascot;
  const guided = window.OmascoteGuidedProducts;
  if (!document.body.classList.contains('teste-chat') || !mascot?.Form || !guided || mascot.testFormInstalled) return;
  const OriginalForm = mascot.Form;
  const originalHideDelivery = mascot.hideDelivery;
  let requestedDelivery = null;
  function hasRequestedDelivery(delivery) {
    return !!(requestedDelivery && delivery && !delivery.batch && delivery.drafts.length === 1 &&
      delivery.drafts[0].id === requestedDelivery.id);
  }
  mascot.hideDelivery = delivery => hasRequestedDelivery(delivery) || originalHideDelivery(delivery);
  const nativeFetch = window.fetch.bind(window);
  const campaign = window.parent.OmascoteCampaign;
  const greetings = /^(?:(?:oi+|ola+|opa|e ai)(?: (?:bom dia|boa tarde|boa noite))?|bom dia|boa tarde|boa noite)(?: (?:tudo bem|tudo bom|como vai|beleza))?$/;
  const videoQuestion = new RegExp('^(?:' + [
    '(?:voces? (?:tambem )?|o mascote )?(?:faz|fazem|faco|tem|fazemos|oferece|oferecem|cria|criam|gera|geram) ',
    '(?:como|onde) (?:que )?(?:eu )?(?:faco|faz|crio|cria|gero|gera) ',
    '(?:da|pode|posso|quero|queria|preciso de|gostaria de) (?:(?:pra )?(?:fazer|criar|gerar) )?'
  ].join('|') + ')?(?:(?:um|em) )?videos?(?: (?:tambem|tbm|tb|sim|aqui|ai))?$');
  const imageKind = '(?:a?imagem|imagens|artes?)';
  const imageRequest = new RegExp('^' +
    '(?:(?:eu )?(?:quero|queria|gostaria de|preciso de|posso) |como (?:eu )?(?:posso |faco (?:para|pra) )|da (?:para|pra) )?' +
    '(?:(?:criar|fazer|gerar|montar|crie|faca) )?(?:uma? )?' + imageKind + '(?: esportivas?| de futebol)?' +
    '(?: (?:(?:para|pra) (?:o meu|meu|o|um) |(?:pro|do) (?:meu )?)(?:time|clube|jogador))?$');
  const imageOptions = new RegExp('^quais (?:sao (?:as |os )?)?(?:(?:tipos|opcoes) de )?' + imageKind +
    '(?: (?:voces? )?(?:tem|faz|fazem|oferece|oferecem)| (?:disponiveis|que (?:tem|voces fazem)))?$');
  const galleryMedia = file => `/atendimento/exemplos-futebol/${file}?v=futebol-gallery-38-1`;
  const galleryExample = (name, code) => ({ name, example: galleryMedia(`${code}.jpg`), video: galleryMedia(`${code}-A.mp4`), poster: galleryMedia(`${code}-A.jpg`) });
  const products = new Map([
    ['mascote_uniforme', { name: 'Mascote do Time', example: '/media/vitrine/mascote-lobos-da-serra.webp' }],
    ['jogador_escudo', galleryExample('Jogador + Escudo', 'J1')],
    ['proximo_jogo', galleryExample('Próximo Jogo', 'P1')],
    ['resultado', galleryExample('Resultado do Jogo', 'R1')],
    ['escudo3d', { name: 'Escudo 3D', example: '/media/escudo3d/capa-10s-20261001.webp' }],
    ['contratacao', galleryExample('Contratação ou Renovação', 'C1')],
    ['escalacao', galleryExample('Escalação', 'E1')],
    ['patrocinador', galleryExample('Patrocinadores', 'S1')]
  ]);

  function mascotVideoOption(id) {
    const options = window.parent.OmascoteMascotExamples?.options.filter(option => option.orderEnabled) || [];
    return options.find(option => option.id === id) || options[0];
  }

  function videoExample(product, values = {}) {
    if (product === 'mascote_uniforme') {
      const option = mascotVideoOption(values.mascot_video_option);
      return { video: option?.videoSrc, poster: option?.posterSrc };
    }
    if (product === 'escudo3d') {
      const model = values.video_model === 'fast' ? 'fast' : 'omni';
      const preview = window.parent.document
        .querySelector('#escudo3dExamples [data-delivery-choice="' + model + '"]')
        ?.closest('article')?.querySelector('video');
      return { video: preview?.dataset.src, poster: preview?.dataset.poster };
    }
    if (values.futebol_scene) {
      return { video: galleryMedia(values.futebol_scene + '.mp4'), poster: galleryMedia(values.futebol_scene + '.jpg') };
    }
    return products.get(product);
  }

  function checkoutLabels() {
    const app = window.parent;
    const hasSession = Boolean(localStorage.getItem('omascote_token'));
    const visitor = !hasSession || app.ia4ContaAutoPendente();
    return {
      image: visitor ? 'Entre para continuar' : app.omascotePrecoArteChat('image'),
      video: app.omascotePrecoArteChat('video'),
      freeOffer: !hasSession && app.omascoteOfertaVisitanteDisponivel() !== false
    };
  }
  const productOrder = [...products.keys()];
  const catalogQuestion = 'Qual destas imagens você quer criar?';
  const catalogRange = `Escolha uma opção de 1 a ${productOrder.length}.`;
  const catalogButtons = productOrder.map((id, index) => `${index + 1}. ${products.get(id).name}`);
  const normalizedCatalogButtons = catalogButtons.map(normalizeMessage);
  const ordinals = ['primeir', 'segund', 'terceir', 'quart', 'quint', 'sext', 'setim', 'oitav'];
  const numberedChoice = new RegExp('^(?:(?:eu )?(?:quero|prefiro|escolho|vou de|fico com) )?' +
    '(?:a |o )?(?:(?:opcao|numero|n) )?(?:(\\d+)(?:[oaºª])?|(' + ordinals.join('|') + ')[ao])(?: opcao)?$');
  const assistantKeyError = /chave da ia foi recusada|invalid_api_key|incorrect api key|api key (?:is )?(?:invalid|expired)/i;

  function normalizeMessage(message) {
    return message.normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  }

  function selectedOption(input, history, draft) {
    const message = catalogMessage(normalizeMessage(input));
    const namedOption = normalizedCatalogButtons.indexOf(message);
    if (namedOption !== -1) return namedOption + 1;
    const match = numberedChoice.exec(message);
    if (!match) return null;
    const lastReply = history.filter(entry => entry?.role === 'assistant').pop();
    const catalogInChat = [catalogQuestion, catalogRange].includes(lastReply?.text);
    const explicitChoice = match[2] || /\bopcao\b/.test(message);
    if (draft && !explicitChoice) return null;
    const welcomeIsActive = !lastReply?.flow && !lastReply?.buttons?.length &&
      document.querySelector('.teste-welcome ol:not([hidden])');
    if (!catalogInChat && !welcomeIsActive) return null;
    return match[1] ? Number(match[1]) : ordinals.indexOf(match[2]) + 1;
  }

  function catalogMessage(message) {
    return message.replace(/^(?:oi|ola|bom dia|boa tarde|boa noite|por favor) /, '').replace(/ por favor$/, '');
  }

  function openListProduct(product, seed) {
    return !window.dispatchEvent(new CustomEvent('omascote:teste-open-list-product', {
      detail: { product, seed }, cancelable: true
    }));
  }

  const pausedDrafts = new Map();
  let draftConversation;
  const imageMode = () => document.body.dataset.testeFormat !== 'image_video';
  window.OmascoteTestCatalog = {
    supports: product => products.has(product),
    draftTitle(draft) {
      const name = products.get(draft.flow)?.name;
      if (draft.flow !== 'proximo_jogo') return name;
      const version = matchOptions[draft.values.photo_mode] || matchOptions['Sem foto'];
      return `${name} · ${version.name}`;
    },
    selectedOption,
    productAt: number => productOrder[number - 1],
    rangeMessage: catalogRange,
    typedAnnouncement,
    imageMode,
    values(product, seed) {
      const fields = { ...seed };
      if (imageMode()) {
        fields.delivery_mode = 'image';
        if (product === 'escudo3d') fields.video_model = '';
        if (product === 'mascote_uniforme') fields.mascot_video_option = '';
      }
      return fields;
    },
    resumeDraft(conversationId, current, product, seed) {
      if (draftConversation !== conversationId) {
        pausedDrafts.clear();
        draftConversation = conversationId;
      }
      if (products.has(current?.flow) && current.stage === 'collect') {
        pausedDrafts.set(current.flow, current);
      }
      const draft = pausedDrafts.get(product);
      if (!draft) return null;
      const existing = { delivery_mode: draft.values.futebol_gallery === 'video' ? 'image_video' : 'image', ...draft.values };
      if (Object.entries(seed).some(([field, value]) => (existing[field] ?? '') !== value)) return null;
      pausedDrafts.delete(product);
      return draft;
    }
  };

  function revealInConversation(element, alignTop = false) {
    const scroll = element.closest('.lab-scroll');
    if (!scroll) return;
    const item = element.getBoundingClientRect();
    const viewport = scroll.getBoundingClientRect();
    const above = item.top - viewport.top;
    const below = item.bottom - viewport.bottom;
    const offset = alignTop || above < 0 ? above : Math.max(0, below);
    if (offset) scroll.scrollBy({ top: offset, behavior: alignTop ? 'instant' : 'auto' });
  }

  function welcomeOptions() {
    const choices = document.createElement('ol');
    choices.setAttribute('aria-label', 'Artes disponíveis');
    choices.hidden = true;
    let closeExample;

    for (const [product, { name, example }] of products) {
      const item = document.createElement('li');
      const row = document.createElement('div');
      row.className = 'teste-welcome-row';
      const select = document.createElement('button');
      select.type = 'button';
      select.className = 'teste-welcome-choice';
      select.textContent = name;
      select.addEventListener('click', () => openListProduct(product));

      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'teste-welcome-toggle';
      const panel = document.createElement('div');
      panel.className = 'teste-welcome-example';
      panel.id = 'teste-exemplo-' + product;
      toggle.setAttribute('aria-controls', panel.id);
      const expand = open => {
        panel.hidden = !open;
        toggle.textContent = open ? 'Fechar exemplo' : 'Ver exemplo';
        toggle.setAttribute('aria-label', `${toggle.textContent} de ${name}`);
        toggle.setAttribute('aria-expanded', String(open));
      };
      expand(false);
      toggle.addEventListener('click', () => {
        const open = panel.hidden;
        closeExample?.();
        closeExample = undefined;
        if (!open) return;
        expand(true);
        const format = imageMode() ? 'image' : 'image_video';
        campaign?.track('galeria', { produto:product, formato:format, alvo:'chat' });
        closeExample = () => {
          panel.querySelector('video')?.pause();
          expand(false);
        };
        let media;
        if (!imageMode()) {
          const { video, poster } = videoExample(product);
          if (!video) {
            panel.textContent = 'Exemplo em vídeo indisponível.';
            return;
          }
          media = document.createElement('video');
          media.controls = true;
          media.playsInline = true;
          media.preload = 'none';
          media.poster = poster || '';
          media.setAttribute('aria-label', `Exemplo em vídeo de ${name}`);
          media.src = video;
          media.addEventListener('play', () => campaign?.track('exemplo_video', {
            produto:product, formato:format
          }), { once:true });
        } else {
          media = document.createElement('img');
          media.alt = `Exemplo de ${name}`;
          media.decoding = 'async';
          media.addEventListener('load', () => {
            if (!panel.hidden) revealInConversation(panel);
          }, { once: true });
          media.src = example;
        }
        media.addEventListener('error', () => {
          panel.textContent = 'Não foi possível carregar o exemplo.';
        }, { once: true });
        if (media.tagName === 'IMG') {
          const openProduct = document.createElement('button');
          openProduct.type = 'button';
          openProduct.className = 'teste-welcome-example-product';
          openProduct.setAttribute('aria-label', 'Abrir ' + name);
          openProduct.addEventListener('click', () => openListProduct(product));
          openProduct.append(media);
          panel.replaceChildren(openProduct);
        } else panel.replaceChildren(media);
        revealInConversation(panel);
      });
      row.append(select, toggle);
      item.append(row, panel);
      choices.append(item);
    }
    return choices;
  }

  let exampleImageMode = imageMode();
  window.addEventListener('omascote:teste-format', () => {
    if (exampleImageMode === imageMode()) return;
    exampleImageMode = imageMode();
    document.querySelector('.teste-welcome-toggle[aria-expanded="true"]')?.click();
  });

  function showWelcome() {
    const welcome = document.querySelector('.lab-scroll .lab-welcome');
    if (!welcome || welcome.querySelector('.teste-welcome')) return;

    const question = 'Qual arte você quer fazer?';
    const intro = document.createElement('div');
    intro.className = 'lab-bubble teste-welcome';
    const prompt = document.createElement('p');
    const accessible = document.createElement('span');
    accessible.className = 'sr-only';
    accessible.textContent = question;
    const typing = document.createElement('span');
    typing.setAttribute('aria-hidden', 'true');
    prompt.append(accessible, typing);

    const choices = welcomeOptions();
    intro.append(prompt, choices);
    welcome.append(intro);

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      typing.textContent = question;
      choices.hidden = false;
      return;
    }
    let characters = 0;
    const timer = window.setInterval(() => {
      if (!intro.isConnected) {
        window.clearInterval(timer);
        return;
      }
      typing.textContent = question.slice(0, ++characters);
      if (characters === question.length) {
        window.clearInterval(timer);
        choices.hidden = false;
      }
    }, 27);
  }

  window.addEventListener('omascote:teste-ready', () => {
    const observer = new MutationObserver(showWelcome);
    observer.observe(document.getElementById('root'), { childList: true, subtree: true });
    showWelcome();
  }, { once: true });

  function chatReply(reply, buttons = []) {
    return new Response(JSON.stringify({ ok: true, reply, buttons, switchFlow: buttons.length > 0, fields: [] }), {
      headers: { 'Content-Type': 'application/json' }
    });
  }

  function assistantUnavailable(draft) {
    return chatReply(draft
      ? 'Não consegui entender sua mensagem agora. Você pode colar os dados da arte diretamente no formulário.'
      : 'Não consegui entender sua mensagem agora. Toque em um dos produtos abaixo para criar sua arte.');
  }

  function assistantEndpoint(input, init) {
    if (typeof input !== 'string' || init?.method !== 'POST') return false;
    const url = new URL(input, location.href);
    return (url.origin === 'https://api.omascote.com.br' && url.pathname === '/atendimento/assistant') ||
      (url.origin === location.origin && url.pathname === '/atendimento-api/assistant');
  }

  window.fetch = async (input, init) => {
    if (!assistantEndpoint(input, init)) return nativeFetch(input, init);
    let request;
    try { request = JSON.parse(init.body); }
    catch { return nativeFetch(input, init); }
    if (typeof request?.message !== 'string') return nativeFetch(input, init);

    const message = normalizeMessage(request.message);
    const format = document.body.dataset.testeFormat;
    if (!request.files?.length && videoQuestion.test(message)) {
      return chatReply(format === 'image_video'
        ? 'Sim, fazemos vídeos! Sua aba “Vídeos” já está selecionada. Escolha o produto para ver as opções.'
        : 'Sim, fazemos vídeos! Toque em “Vídeos” no topo da tela e escolha o produto.');
    }
    const imageMessage = catalogMessage(message);
    if (!request.files?.length && (imageRequest.test(imageMessage) || imageOptions.test(imageMessage))) {
      if (format === 'image_video') window.dispatchEvent(new Event('omascote:teste-select-image'));
      return chatReply(catalogQuestion, catalogButtons);
    }
    if (!request.files?.length && greetings.test(message)) {
      return chatReply(request.draft
        ? 'Olá! Podemos continuar seu pedido. Coloque os dados da arte no formulário e anexe as imagens que faltam.'
        : 'Olá! Qual arte você quer criar? Toque em um dos produtos abaixo para começar.');
    }

    // Keep the original conversation and draft handling, even if the assistant rejects its credentials.
    let response;
    const history = Array.isArray(request.history) ? request.history.filter(entry => !entry?.draftId).map(entry => {
      if (!entry?.orderIds) return entry;
      const { orderIds, ...message } = entry;
      return message;
    }) : request.history;
    try { response = await nativeFetch(input, { ...init, body: JSON.stringify({ ...request, history, surface: 'app-teste', format }) }); }
    catch (error) {
      if (error?.name !== 'TypeError') throw error;
      return assistantUnavailable(request.draft);
    }
    if (response.ok) return response;
    const error = await response.clone().json().catch(() => null);
    if (![401, 403, 429].includes(response.status) && response.status < 500 &&
        !assistantKeyError.test(String(error?.error || '') + ' ' + String(error?.code || ''))) return response;
    return assistantUnavailable(request.draft);
  };

  const matchOptions = {
    Mascote: { name: 'Com mascote', upload: 'Imagem do mascote' },
    Jogador: { name: 'Com jogador', upload: 'Foto do jogador' },
    Time: { name: 'Com o time', upload: 'Foto do time' },
    Atleta: { name: 'Com atleta', upload: 'Foto do atleta' },
    Equipe: { name: 'Com a equipe', upload: 'Foto da equipe' },
    'Não tenho mascote': { name: 'Com mascote' },
    'Sem foto': { name: 'Só escudos' }
  };
  const matchPhotoChoices = [['Mascote', 'Mascote'], ['Jogador', 'Jogador'], ['Time', 'Time'], ['Sem foto', 'Só escudos']];
  const matchPhotoAliases = { Atleta: 'Jogador', Equipe: 'Time', 'Não tenho mascote': 'Mascote' };
  const individualPhotoModes = { Jogador: 'Atleta', Time: 'Equipe' };
  const uploadLabels = {
    home_crest: 'Escudo A', away_crest: 'Escudo B', team_crest: 'Escudo do time',
    opponent_crest: 'Escudo adversário', player_photos: 'Foto do jogador', uniform_image: 'Uniforme',
    jersey_reference: 'Foto da camiseta', reference_layout: 'Arte de referência',
    team_photo: 'Foto do time', sponsor_logos: 'Logos dos patrocinadores'
  };
  const uploadOrder = ['player_photos', 'team_crest', 'home_crest', 'away_crest', 'opponent_crest'];
  const fixtureSeparator = /\s+(?:x|vs\.?|versus|contra|enfrenta)\s+|\s*×\s*/i;
  const scorePair = /^(\d+)\s*(?:x|×|a|[-–—])\s*(\d+)$/i;
  const genericCompetition = 'Futebol';
  const oneLine = value => String(value || '').replace(/[\r\n]+/g, ' ');

  function playerLines(value) {
    return (value || '').split(/\r?\n/).filter(line => line.trim());
  }

  function readPlayer(values, contract) {
    const row = playerLines(values.players)[0] || '';
    const [name = '', position = '', third = '', fourth = '', fifth = ''] =
      row.includes(' | ') ? row.split(' | ') : row.split('|');
    return {
      name, position, number: contract ? fifth : third,
      announcement: third.trim() === 'Renovado' || (!third.trim() && values.announcement === 'Renovado') ? 'Renovado' : 'Contratado',
      jersey: fourth.trim() === 'Sim' || (!fourth.trim() && values.jersey_requested === 'Sim')
    };
  }

  function splitTeams(value) {
    const canonical = value.match(/^(.*?) x (.*)$/i);
    if (canonical) return [canonical[1], canonical[2]];
    const [home = '', ...opponents] = value.split(fixtureSeparator);
    return [home, opponents.join(' x ')];
  }

  function splitResult(value) {
    const input = oneLine(value).trim();
    const score = input.match(/^(.+?)\s+(\d+)\s*(?:x|×|a|[-–—])\s*(\d+)\s+(.+)$/i);
    if (score) return [score[1], score[4], score[2] + ' x ' + score[3]];
    const victory = input.match(/^(.+?)\s+venceu\s+(.+?)\s+por\s+(\d+)\s*(?:x|×|a)\s*(\d+)\.?$/i);
    if (victory) return [victory[1], victory[2], victory[3] + ' x ' + victory[4]];
    const lines = playerLines(value).map(line => line.trim());
    const points = lines.find(line => scorePair.test(line));
    const fixture = lines.find(line => line !== points && fixtureSeparator.test(line));
    if (points && fixture) return [...splitTeams(fixture), points];
    return ['', '', input];
  }

  function joinResult(home, away, value) {
    const score = scorePair.exec(value);
    return score && home && away ? home + ' ' + score[1] + ' x ' + score[2] + ' ' + away : value;
  }

  const savedTime = /(?:^|\s|,)(?:[àa]s\s+|pelas?\s+)?((?:\d{1,2}(?::\d{1,2}|\s*h(?:rs?|oras?)?(?:\d{1,2})?|\s+horas?(?:\s*e\s*\d{1,2})?)|meio[- ]dia|meia[- ]noite)(?:\s+e meia)?(?:\s+d[aeo]\s+(?:manh[ãa]|tarde|noite))?)/iu;

  function splitSchedule(value) {
    const input = oneLine(value).trim();
    const iso = input.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2})/);
    if (iso) return [iso[3] + '/' + iso[2] + '/' + iso[1], iso[4]];
    const time = savedTime.exec(input) || /(?:^|\s)[àa]s\s+(\d{1,2}(?:\s+(?:da|de)\s+(?:manh[ãa]|tarde|noite))?)(?!\d)/iu.exec(input);
    if (!time) return [input, ''];
    const date = (input.slice(0, time.index) + ' ' + input.slice(time.index + time[0].length))
      .replace(/^[\s,]+|[\s,]+$/g, '').replace(/\s+/g, ' ');
    return [date, time[1].trim()];
  }

  const gallery = window.OmascoteFutebol;
  if (gallery?.open) {
    const openGallery = gallery.open;
    gallery.open = async (product, info, finish) => {
      const photo = product === 'proximo_jogo' ? document.body.dataset.testePhotoMode : '';
      const announcement = product === 'contratacao' ? document.body.dataset.testeAnnouncement : '';
      const finishSelection = seed => {
        if (photo) {
          delete document.body.dataset.testePhotoMode;
          window.dispatchEvent(new Event('omascote:teste-match-consumed'));
        }
        if (announcement) {
          delete document.body.dataset.testeAnnouncement;
          window.dispatchEvent(new Event('omascote:teste-announcement-consumed'));
        }
        finish({ ...seed, ...(photo ? { photo_mode: photo } : {}),
          ...(announcement ? { announcement } : {}) });
      };
      if (document.body.dataset.testeFormat === 'image') {
        // Use the official gallery's default flow, with the photo variant chosen in the chat.
        finishSelection({});
        return;
      }
      return openGallery(product, info, finishSelection);
    };
  }

  function typedAnnouncement(input) {
    const value = input.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase().trim().replace(/[.!?]+$/, '').replace(/\s+/g, ' ');
    const intent = /^(?:(?:eu )?quero (?:fazer )?(?:uma )?)?(renovacao|renovar|contratacao|contratar)(?: (?:de |do |um )?jogador)?$/.exec(value);
    if (!intent) return null;
    return intent[1].startsWith('renov') ? 'Renovado' : 'Contratado';
  }

  function TestForm(props) {
    const React = props.react;
    const h = React.createElement;
    const draft = props.draft;
    const { flow, values, files } = draft;
    const isMatch = flow === 'proximo_jogo';
    const isResult = flow === 'resultado';
    const offersMatchPhoto = isMatch || isResult;
    const contract = flow === 'contratacao';
    const singlePlayer = contract || flow === 'jogador_escudo';
    const isMascot = flow === 'mascote_uniforme';
    const isCrest = flow === 'escudo3d';
    const isLineup = flow === 'escalacao';
    const isSponsor = flow === 'patrocinador';
    const sportContext = window.parent.omascoteChatSportContext(values);
    const photoMode = matchOptions[values.photo_mode] ? values.photo_mode : 'Sem foto';
    const selectedMatch = matchOptions[photoMode];
    const activePhotoChoice = matchPhotoAliases[photoMode] || photoMode;
    const offersMascotInput = offersMatchPhoto && activePhotoChoice === 'Mascote';
    const player = readPlayer(values, contract);
    const rows = singlePlayer ? playerLines(values.players) : [];
    const playerPhotos = singlePlayer ? files.filter(file => file.field === 'player_photos') : [];
    const multiplePlayers = rows.length > 1 || playerPhotos.length > 1;
    const selectedVideo = values.futebol_gallery === 'video';
    const footballVideo = gallery?.supports(flow);
    const mascotVideo = isMascot && mascotVideoOption(values.mascot_video_option);
    const fixedFormat = values.futebol_gallery ? (selectedVideo ? 'image_video' : 'image') :
      isCrest || isMascot ? values.delivery_mode : '';
    const [format, setFormat] = React.useState(() => document.body.dataset.testeFormat || 'image');
    const delivery = fixedFormat || format;
    const [checkout, setCheckout] = React.useState(checkoutLabels);
    const [checkingVideo, setCheckingVideo] = React.useState(false);
    const [showExample, setShowExample] = React.useState(false);
    const [exampleError, setExampleError] = React.useState(false);
    const [error, setError] = React.useState(null);
    const [keepFirst, setKeepFirst] = React.useState(false);
    const container = React.useRef(null);
    const errorNotice = React.useRef(null);
    const examplePanel = React.useRef(null);
    const errorId = React.useId();
    const exampleId = React.useId();
    const fields = guided.visibleFields(props.fields, flow);
    const byKey = key => fields.find(field => field.key === key);
    const photoLabel = offersMascotInput ? matchOptions.Mascote.upload : selectedMatch.upload;
    const photoField = photoLabel
      ? { key: 'match_photo', type: 'images', maxFiles: 1, required: !offersMascotInput, label: photoLabel }
      : null;

    React.useEffect(() => {
      const change = () => setFormat(document.body.dataset.testeFormat || 'image');
      window.addEventListener('omascote:teste-format', change);
      return () => window.removeEventListener('omascote:teste-format', change);
    }, []);
    React.useEffect(() => {
      const app = window.parent;
      const updateCheckout = () => setCheckout(checkoutLabels());
      const unsubscribe = window.OmascoteTesterImageBonus?.subscribe(updateCheckout);
      app.addEventListener('omascote:tester-bonus', updateCheckout);
      app.addEventListener('omascote:visitor-offer', updateCheckout);
      app.addEventListener('storage', updateCheckout);
      let active = true;
      app.omascoteCarregarCatalogoArtes().then(() => {
        if (active) updateCheckout();
      }).catch(() => {});
      if (footballVideo) void gallery.load();
      return () => {
        active = false;
        unsubscribe?.();
        app.removeEventListener('omascote:tester-bonus', updateCheckout);
        app.removeEventListener('omascote:visitor-offer', updateCheckout);
        app.removeEventListener('storage', updateCheckout);
      };
    }, [footballVideo]);
    React.useEffect(() => {
      if (!showExample) return;
      const frame = requestAnimationFrame(() => {
        if (examplePanel.current) revealInConversation(examplePanel.current);
      });
      return () => cancelAnimationFrame(frame);
    }, [showExample]);
    React.useEffect(() => {
      if (draft.stage !== 'collect') return;
      if (!values.sport) props.changeField('sport', 'Futebol');
      if ((isMatch || isResult) && !values.competition) props.changeField('competition', genericCompetition);
      if (isResult && sportContext.structuredScore && values.score && !values.teste_fields_score) {
        const [home, away, score] = splitResult(values.score);
        const normalized = joinResult(home, away, score);
        if (home && away && normalized !== values.score) props.changeField('score', normalized);
      }
      for (const field of props.fields) {
        if (field.required && field.defaultValue && !values[field.key]) props.changeField(field.key, field.defaultValue);
      }
    }, [draft.id, draft.stage, values]);
    React.useEffect(() => {
      if (!keepFirst) return;
      if (playerPhotos.length > 1) {
        // Native removals each use the latest draft. Keep the first player's paired photo.
        uploadParts(byKey('player_photos')).removals.at(-1)?.props.onClick();
      } else {
        setKeepFirst(false);
      }
    }, [keepFirst, playerPhotos.length]);
    React.useEffect(() => {
      if (!hasRequestedDelivery(props.pendingDelivery) || requestedDelivery.id !== draft.id) return;
      const choice = requestedDelivery.mode;
      requestedDelivery = null;
      void props.confirmDelivery(choice);
    }, [props.pendingDelivery]);
    React.useEffect(() => () => {
      if (requestedDelivery?.id === draft.id) requestedDelivery = null;
    }, [draft.id]);
    React.useEffect(() => {
      campaign?.track('formulario', { produto:flow, formato:delivery }, { once:'formulario:' + draft.id });
      const frame = requestAnimationFrame(() => {
        const form = container.current;
        if (form && !form.nextElementSibling?.matches('.lab-message')) {
          revealInConversation(form, true);
        }
      });
      return () => cancelAnimationFrame(frame);
    }, [draft.id]);
    React.useEffect(() => {
      for (const field of new Set(files.map(file => file.field))) {
        campaign?.track('anexo', { produto:flow, formato:delivery, etapa_formulario:field },
          { once:'anexo:' + draft.id + ':' + field });
      }
    }, [files, draft.id, delivery, flow]);

    React.useEffect(() => {
      const field = error?.attachment ? error.field : error?.field === 'mascot_description' ? 'match_photo' : '';
      if (!field || !files.some(file => file.field === field)) return;
      setError(null);
    }, [error, files]);

    React.useLayoutEffect(() => {
      const notice = errorNotice.current;
      if (!notice) return;
      notice.focus({ preventScroll: true });
      revealInConversation(notice.parentElement);
    }, [error]);

    function update(key, value) {
      setError(null);
      if (values[key] !== value) props.changeField(key, value);
    }

    function invalidField(field) {
      return error?.field === field
        ? { 'aria-invalid': 'true', 'aria-describedby': errorId }
        : {};
    }

    function validationNotice() {
      return h('p', { className: 'teste-validation', id: errorId, role: 'alert', tabIndex: -1,
        ref: errorNotice }, error.message);
    }

    function updatePlayer(patch) {
      const next = { ...player, ...patch };
      const clean = part => part.replace(/[|\r\n]+/g, ' ');
      const row = contract
        ? [next.name, next.position, next.announcement, next.jersey ? 'Sim' : 'Não', next.number]
        : [next.name, next.position, next.number];
      update('players', row.map(clean).join('|'));
    }

    function uploadParts(field) {
      const node = field && props.renderField(field);
      const [picker, thumbnails] = React.Children.toArray(node?.props.children);
      const [icon, , input] = React.Children.toArray(picker?.props.children);
      const removals = React.Children.toArray(thumbnails?.props.children)
        .map(preview => React.Children.toArray(preview.props.children).find(child => child.type === 'button'))
        .filter(Boolean);
      return { node, icon, input, removals };
    }

    function chooseMatchPhoto(choice) {
      if (choice === activePhotoChoice) return;
      campaign?.track('versao', { produto:flow, formato:delivery, versao:choice === 'Sem foto' ? 'so_escudos' : choice.toLowerCase() });
      const mode = (sportContext.individual && individualPhotoModes[choice]) || choice;
      uploadParts(photoField || { key: 'match_photo', type: 'images', maxFiles: 1 }).removals[0]?.props.onClick();
      update('photo_mode', mode);
      if (values.futebol_scene) update('futebol_scene', '');
    }

    function attachment(field, compact = false) {
      const label = uploadLabels[field.key] || field.label;
      const { node, icon: imageIcon, input, removals } = uploadParts({
        ...field, label, ...(field.key === 'player_photos' ? { maxFiles: 1 } : {})
      });
      if (input?.type !== 'input' || input.props.type !== 'file') return node;

      const attached = files.some(file => file.field === field.key);
      const icon = /crest$/.test(field.key)
        ? h('svg', { viewBox: '0 0 24 24', 'aria-hidden': true, fill: 'none', stroke: 'currentColor', strokeWidth: 1.8 },
          h('path', { d: 'M12 22s8-3.2 8-10V5c-3.5 0-6-1.8-8-3-2 1.2-4.5 3-8 3v7c0 6.8 8 10 8 10Z' }))
        : imageIcon;
      const quantity = removals.length > 1 && field.key !== 'player_photos' ? ' (' + removals.length + ')' : '';
      return h('div', { className: 'teste-field teste-attachment', key: field.key,
        'data-field': field.key, 'data-attached': String(attached) },
        h('button', {
          className: 'upload-button', type: 'button',
          disabled: multiplePlayers && field.key === 'player_photos',
          'aria-label': attached ? label + ' (anexado, toque para trocar)' : label,
          ...invalidField(field.key),
          title: compact ? label : undefined,
          onClick: event => event.currentTarget.parentElement.querySelector('input[type="file"]').click()
        }, compact && attached ? h('span', { 'aria-hidden': 'true' }, '✓') : icon, compact ? null : label, quantity),
        input,
        removals.length ? React.cloneElement(removals.at(-1), {
          className: 'teste-remove',
          disabled: multiplePlayers && field.key === 'player_photos',
          'aria-label': (quantity ? 'Remover último anexo: ' : 'Remover anexo: ') + label
        }, h('span', { 'aria-hidden': true }, '×')) : null);
    }

    function text(field, label, placeholder, options = {}) {
      const { value = values[field] || '', write = next => update(field, next), ...attributes } = options;
      const input = h('input', {
        key: field, 'data-field': field, 'aria-label': label, placeholder,
        type: 'text', maxLength: 160, ...attributes, ...invalidField(field),
        value: oneLine(value), onChange: event => write(event.target.value)
      });
      if (!attributes.required) return input;
      return h('div', { className: 'teste-field', key: field },
        error?.field === field ? validationNotice() : null, input);
    }

    function groupedText(field, split, join, specs) {
      const source = values[field] || '';
      const key = 'teste_fields_' + field;
      let saved;
      try { saved = JSON.parse(values[key]); } catch { /* Older drafts store only the assembled value. */ }
      const parts = saved?.source === source && Array.isArray(saved.parts) &&
          saved.parts.length === specs.length && saved.parts.every(part => typeof part === 'string')
        ? saved.parts : split(source);
      return specs.map(([id, label, placeholder, required], index) => text(id, label, placeholder, {
        required, value: parts[index],
        write(value) {
          const next = [...parts];
          next[index] = value;
          const source = join(...next.map(part => part.trim()));
          update(field, source);
          update(key, JSON.stringify({ source, parts: next }));
        }
      }));
    }

    function rowFields(key, minimum, maximum, name, detail, numeric = false) {
      const rows = playerLines(values[key]).map(row => {
        const [first, second = ''] = row.split('|');
        return [first, second];
      });
      const save = next => update(key, next.map(row => row.join('|')).join('\n'));
      const input = (label, index, column) => text(key + '-' + index + '-' + column, label, label, {
        value: rows[index][column],
        ...(column === 1 && numeric ? { inputMode: 'numeric', maxLength: 3 } : {}),
        write(value) {
          const next = rows.map(row => [...row]);
          next[index][column] = value.replace(/\|/g, ' ');
          save(next);
        }
      });
      while (rows.length < minimum) rows.push(['', '']);
      const names = rows.map((_, index) => h('div', { key: index, className: 'teste-paired-row' },
        input(name + ' ' + (index + 1), index, 0),
        numeric ? input(detail + ' ' + (index + 1), index, 1) : null,
        rows.length > minimum ? h('button', { type: 'button', className: 'teste-field-remove',
          'aria-label': 'Remover ' + name.toLowerCase() + ' ' + (index + 1),
          onClick: () => save(rows.filter((_, row) => row !== index)) }, '×') : null));
      const add = rows.length < maximum ? h('button', { key: key + '-add', type: 'button', className: 'teste-field-add',
        onClick: () => save([...rows, ['', '']]) }, '+ ' + name) : null;
      return {
        names: [...names, add],
        details: numeric ? [] : rows.map((_, index) => input(detail + ' ' + (index + 1), index, 1)),
        filled: rows.filter(([item]) => item.trim()).length,
        incomplete: numeric && rows.some(([item, count]) => count.trim() && (!item.trim() || !/^\d+$/.test(count.trim())))
      };
    }

    function select(field, label, value, options, write = next => update(field, next)) {
      return h('select', { 'data-field': field, 'aria-label': label, value, key: field,
        onChange: event => write(event.target.value) },
      options.map(([key, name]) => h('option', { value: key, key }, name)));
    }

    const uploadFields = fields.filter(field => field.type === 'images' && (!offersMatchPhoto || field.key !== 'match_photo') &&
      (!isMatch || ['home_crest', 'away_crest'].includes(field.key)));
    const reference = contract ? uploadFields.find(field => field.key === 'reference_layout') : null;
    const uploadItems = [
      ...uploadOrder.map(key => uploadFields.find(field => field.key === key)).filter(Boolean),
      ...uploadFields.filter(field => !uploadOrder.includes(field.key) && field !== reference)
    ];
    if (offersMatchPhoto && !offersMascotInput && photoField) uploadItems.push(photoField);

    const details = [];
    const optional = [];
    const teams = [['home', 'Time A', 'Time A', true], ['away', 'Time B', 'Time B', true]];
    const row = (key, children) => h('div', { key, className: 'teste-field-row' }, children);
    const schedule = required => row('schedule', groupedText('match_datetime', splitSchedule,
      (date, hour) => [date, hour && 'às ' + hour.replace(/^[àa]s\s+/i, '')].filter(Boolean).join(' '),
      [['date', 'Data do jogo', 'Data · 07/12', required], ['time', 'Horário do jogo', 'Horário · 16:00', required]]));
    const roster = isLineup ? rowFields('players', 2, 30, 'Jogador', 'Posição do jogador') : null;
    const scorers = isResult && byKey('scorers') ? rowFields('scorers', 0, 20, 'Artilheiro', 'Gols', true) : null;

    if (isMatch || isLineup) {
      details.push(sportContext.individual ? text('matchup', 'Confronto', 'Confronto', { required: true }) :
        row('teams', groupedText('matchup', splitTeams, (home, away) => home || away ? home + ' x ' + away : '', teams)));
      if (isMatch) details.push(schedule(true));
      else {
        details.push(...roster.names);
        optional.push(...roster.details, schedule(false));
      }
      optional.push(text('venue', 'Local do jogo', 'Local ou estádio'));
    }
    if (isResult) {
      if (sportContext.structuredScore) {
        const inputs = groupedText('score', splitResult, joinResult, [...teams, ['score', 'Placar', 'Placar · 2 x 1', true]]);
        details.push(row('teams', inputs.slice(0, 2)), inputs[2]);
      } else details.push(text('score', 'Resultado', 'Resultado da disputa', { required: true }));
      optional.push(text('headline', 'Frase na arte', 'Frase na arte'));
      if (scorers) optional.push(...scorers.names);
    }
    if (isMatch || isResult || isLineup) optional.unshift(text('competition', 'Campeonato', 'Campeonato'));
    if (isMatch || isResult) optional.push(text('section_title', 'Título da seção', 'Título da seção'));
    if (singlePlayer) {
      const playerInput = (key, label, required = false, attributes = {}) => text('player_' + key, label, label, {
        required, value: player[key], write: value => updatePlayer({ [key]: value }), ...attributes
      });
      details.push(playerInput('name', 'Nome do jogador', true));
      (contract ? details : optional).push(playerInput('position', 'Posição do jogador', contract));
      optional.push(playerInput('number', 'Número da camisa', false, { inputMode: 'numeric', maxLength: 3 }));
    }
    if (isMascot) {
      details.push(text('mascot_animal', 'Animal ou personagem', 'Mascote · ex.: leão', { required: true }));
      if (!byKey('sport_context')?.required) optional.push(text('sport_context', 'Cenário', 'Cenário'));
    }
    if (isSponsor) {
      details.push(text('title', 'Título da arte', 'Título da arte', { required: true }));
      optional.push(text('headline', 'Frase na arte', 'Frase na arte'));
    }
    if (contract) {
      if (!values.announcement && !selectedVideo) details.push(select('announcement', 'Tipo de anúncio', player.announcement,
        [['Contratado', 'Contratação'], ['Renovado', 'Renovação']], announcement => updatePlayer({ announcement })));
      optional.push(h('label', { className: 'teste-check', key: 'jersey_requested' },
        h('input', { type: 'checkbox', checked: player.jersey, disabled: multiplePlayers, onChange: event => {
          if (!event.target.checked) uploadParts(byKey('jersey_reference')).removals[0]?.props.onClick();
          updatePlayer({ jersey: event.target.checked });
        } }), 'Camiseta personalizada'));
      if (reference) optional.push(attachment(reference));
    }
    const sport = byKey('sport');
    if (!isMatch && sport?.options) optional.push(select('sport', 'Esporte', values.sport,
      sport.options.map(option => [option, option])));
    if (byKey('other_sport')) details.push(text('other_sport', 'Modalidade', 'Nome da modalidade', { required: true }));
    if (byKey('sport_context')?.required) details.push(text('sport_context', 'Local e equipamentos', 'Local e equipamentos', { required: true }));

    const imageValues = {
      delivery_mode: 'image', video_model: '', mascot_video_option: '',
      futebol_gallery: footballVideo ? 'image' : '', futebol_rank: '', futebol_scene: ''
    };
    const videoValues = {
      delivery_mode: 'image_video',
      video_model: isCrest && values.video_model === 'fast' ? 'fast' : 'omni',
      mascot_video_option: mascotVideo?.id || '',
      futebol_gallery: footballVideo ? 'video' : '',
      futebol_rank: footballVideo ? (selectedVideo && values.futebol_rank === '1' ? '1' : '0') : '',
      futebol_scene: selectedVideo ? values.futebol_scene || '' : ''
    };
    const bonus = window.OmascoteTesterImageBonus;
    const imageDraft = { ...draft, values: { ...values, ...imageValues } };
    const imagePrice = checkout.freeOffer ? 'Grátis' :
      bonus?.eligibleImage(flow, imageDraft, { deliveryMode: 'image' }) ? 'Grátis' : checkout.image;
    const preview = showExample ? videoExample(flow, exampleValues()) : null;

    function matchValues() {
      if (!offersMascotInput) return {};
      const hasPhoto = files.some(file => file.field === 'match_photo');
      const mode = hasPhoto ? 'Mascote' : 'Não tenho mascote';
      return mode === photoMode ? {} : { photo_mode: mode, futebol_scene: '' };
    }

    function exampleValues() {
      const fields = { ...values, ...videoValues, ...matchValues() };
      if (footballVideo) {
        try {
          const [option] = window.parent.omascotePreviewFutebol({ ...draft, values: fields });
          if (option) fields.futebol_scene = option.id;
        } catch { /* A sample is also available before the form is filled in. */ }
      }
      return fields;
    }

    const heading = contract && (values.announcement || selectedVideo)
      ? (player.announcement === 'Renovado' ? 'Renovação de jogador' : 'Contratação de jogador')
      : props.product.name;

    async function send(mode) {
      if (props.busy || props.pendingDelivery || checkingVideo || multiplePlayers || keepFirst) return;
      campaign?.track('envio_tentado', { produto:flow, formato:mode });
      const blocked = (field, reason, message) => {
        setError({ field, message, attachment: reason === 'anexo_obrigatorio' });
        campaign?.track('validacao', { produto:flow, formato:mode, etapa_formulario:field, alvo:reason });
      };
      const missing = [...container.current.querySelectorAll('input[required]')].find(input => !input.value.trim());
      if (missing) {
        const message = missing.dataset.field === 'mascot_animal'
          ? 'Escreva qual mascote você quer. Ex.: leão.'
          : 'Preencha o campo “' + missing.getAttribute('aria-label') + '”.';
        blocked(missing.dataset.field, 'campo_obrigatorio', message);
        return;
      }
      const scoreField = isResult && sportContext.structuredScore ? container.current.querySelector('[data-field="score"]') : null;
      if (scoreField && !scorePair.test(scoreField.value.trim())) {
        blocked('score', 'dados_invalidos', 'Informe o placar como 2 x 1.');
        return;
      }
      if (roster && roster.filled < (sportContext.individual ? 1 : 2)) {
        blocked('players', 'dados_invalidos', 'Preencha os nomes dos jogadores da escalação.');
        return;
      }
      if (scorers?.incomplete) {
        blocked('scorers', 'dados_invalidos', 'Confira o nome e a quantidade de gols de cada artilheiro.');
        return;
      }
      const missingUpload = uploadItems.find(field => field.required && !files.some(file => file.field === field.key));
      if (missingUpload) {
        const label = uploadLabels[missingUpload.key] || missingUpload.label;
        blocked(missingUpload.key, 'anexo_obrigatorio', 'Toque em “' + label + '” para anexar a imagem.');
        return;
      }
      if (offersMascotInput) {
        const hasPhoto = files.some(file => file.field === 'match_photo');
        if (!hasPhoto && !values.mascot_description?.trim()) {
          blocked('mascot_description', 'descricao_ou_anexo', 'Escreva ou adicione o mascote.');
          return;
        }
      }
      const video = mode === 'image_video';
      const updates = { ...(video ? videoValues : imageValues), ...matchValues() };
      const orderDraft = { ...draft, values: { ...values, ...updates } };
      const issues = props.validate(orderDraft);
      if (issues.length) {
        blocked('', 'dados_invalidos', issues[0]);
        return;
      }
      if (video && footballVideo) {
        setCheckingVideo(true);
        try {
          if (!await gallery.load()) throw new Error('Os modelos de vídeo estão indisponíveis agora. Tente novamente.');
          if (!container.current?.isConnected) return;
          const [option] = window.parent.omascotePreviewFutebol(orderDraft);
          if (!option) throw new Error('Confira o modelo de vídeo.');
          updates.futebol_scene = orderDraft.values.futebol_scene = option.id;
        } catch (failure) {
          if (container.current?.isConnected) blocked('', 'video_indisponivel', failure.message);
          return;
        } finally {
          if (container.current?.isConnected) setCheckingVideo(false);
        }
      }
      if (video && (isMascot ? !mascotVideo : !isCrest && !footballVideo)) {
        blocked('', 'video_indisponivel', 'O vídeo deste produto está indisponível agora.');
        return;
      }
      setError(null);
      for (const [key, value] of Object.entries(updates)) {
        if ((values[key] || '') !== value) props.changeField(key, value);
      }
      bonus?.recordReviewed(orderDraft, mode);
      if (!isCrest && !updates.futebol_gallery) {
        requestedDelivery = { id: draft.id, mode };
      }
      void props.submit();
    }

    return h('section', { className: 'lab-form teste-form', ref: container, 'data-teste-product': flow,
      onFocus: event => {
        const field = event.target.closest('[data-field]')?.dataset.field;
        if (field) campaign?.track('campo', { produto:flow, formato:delivery, etapa_formulario:field },
          { once:'campo:' + draft.id + ':' + field });
      },
      'aria-label': 'Informações para ' + props.product.name },
      h('p', { className: 'teste-heading' }, heading),
      h('span', { className: 'sr-only', 'aria-live': 'polite' }, props.saveStatus),
      draft.stage !== 'collect'
        ? h('p', { className: 'lab-submit-status', role: 'status' }, 'Enviando pedido…')
        : h('fieldset', { className: 'teste-fields', disabled: props.busy || checkingVideo },
          offersMatchPhoto ? h('div', { className: 'teste-photo-options', role: 'group', 'aria-label': 'Foto da arte' },
            matchPhotoChoices.map(([mode, label]) => h('button', { type: 'button', key: mode,
              'aria-pressed': activePhotoChoice === mode, onClick: () => chooseMatchPhoto(mode) }, label))) : null,
          uploadItems.length ? h('div', { className: 'teste-attachments' },
            error?.attachment ? validationNotice() : null, uploadItems.map(field => attachment(field))) : null,
          offersMascotInput ? h('div', null,
            error?.field === 'mascot_description' ? validationNotice() : null,
            h('div', { className: 'teste-mascot-input' },
              text('mascot_description', 'Descrição do mascote', 'Escreva ou adicione o mascote'), attachment(photoField, true))) : null,
          ...details,
          optional.length ? h('details', { className: 'teste-optional', onToggle: event => {
            if (event.currentTarget.open) campaign?.track('opcional', { produto:flow, formato:delivery });
          } },
            h('summary', null, 'Opcional'), h('div', { className: 'teste-optional-fields' }, optional)) : null,
          multiplePlayers ? h('div', { className: 'teste-player-reset' },
            h('p', { className: 'teste-error', role: 'status' }, 'Este rascunho tem mais de um jogador.'),
            h('button', { type: 'button', disabled: keepFirst, onClick: () => {
              update('players', rows[0] || '');
              setKeepFirst(true);
            } }, 'Manter só o primeiro jogador')) : null,
          error && ['', 'players', 'scorers'].includes(error.field)
            ? h('div', null, validationNotice()) : null,
          h('div', { className: 'teste-order-actions' },
            h('button', { className: 'teste-send', type: 'button', disabled: multiplePlayers || keepFirst,
              onClick: () => void send('image') },
              h('span', null, 'Enviar imagem'), h('strong', null, imagePrice)),
            h('div', { className: 'teste-video-action' },
              h('button', { className: 'teste-send teste-send-video', type: 'button', disabled: multiplePlayers || keepFirst,
                onClick: () => void send('image_video') },
                h('span', null, 'Enviar vídeo'), h('strong', null, checkout.video)),
              h('button', { className: 'teste-video-example-toggle', type: 'button',
                'aria-controls': exampleId, 'aria-expanded': showExample, onClick: () => {
                  if (!showExample) campaign?.track('galeria', { produto:flow, formato:'image_video', alvo:'formulario' });
                  setExampleError(false);
                  setShowExample(!showExample);
                } }, showExample ? 'Fechar exemplo' : '▶ Ver exemplo de vídeo'))),
          h('div', { className: 'teste-video-example', id: exampleId, ref: examplePanel, hidden: !showExample },
            preview?.video && !exampleError
              ? h('video', { key: preview.video, src: preview.video, poster: preview.poster, controls: true,
                playsInline: true, preload: 'none', 'aria-label': 'Exemplo em vídeo de ' + products.get(flow).name,
                onError: () => setExampleError(true),
                onPlay: () => campaign?.track('exemplo_video', { produto:flow, formato:'image_video' },
                  { once:'exemplo-formulario:' + draft.id + ':' + preview.video }) })
              : showExample && h('p', { role: 'status' }, 'Não foi possível carregar o exemplo de vídeo.'))));
  }

  mascot.Form = props => props.integrated && products.has(props.draft.flow)
    ? props.react.createElement(TestForm, { ...props, key: props.draft.id })
    : props.react.createElement(OriginalForm, props);
  mascot.testFormInstalled = true;
})();
