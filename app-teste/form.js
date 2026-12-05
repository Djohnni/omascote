/* Only the test frame replaces the form presentation. The original chat still owns
   its draft, input handlers, uploads, validation, checkout and order submission. */
(() => {
  'use strict';
  const mascot = window.OmascoteGuidedMascot;
  const guided = window.OmascoteGuidedProducts;
  if (!document.body.classList.contains('teste-chat') || !mascot?.Form || !guided || mascot.testFormInstalled) return;
  const OriginalForm = mascot.Form;
  const originalHideDelivery = mascot.hideDelivery;
  let mascotDelivery = null;
  function hasMascotDelivery(delivery) {
    return !!(mascotDelivery && delivery && !delivery.batch && delivery.drafts.length === 1 &&
      delivery.drafts[0].id === mascotDelivery.id);
  }
  mascot.hideDelivery = delivery => hasMascotDelivery(delivery) || originalHideDelivery(delivery);
  const nativeFetch = window.fetch.bind(window);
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
  let draftText;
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
      if ((product === 'proximo_jogo' || product === 'resultado') && !fields.photo_mode) fields.photo_mode = 'Sem foto';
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
        draftText = undefined;
      }
      if (products.has(current?.flow) && current.stage === 'collect') {
        pausedDrafts.set(current.flow, { draft: current, text: draftText?.id === current.id ? draftText.text : null });
      }
      const saved = pausedDrafts.get(product);
      if (!saved) return null;
      const { draft } = saved;
      const existing = { delivery_mode: draft.values.futebol_gallery === 'video' ? 'image_video' : 'image', ...draft.values };
      if (Object.entries(seed).some(([field, value]) => (existing[field] ?? '') !== value)) return null;
      pausedDrafts.delete(product);
      draftText = { id: draft.id, text: saved.text };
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

    for (const [product, { name, example, video, poster }] of products) {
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
        closeExample = () => {
          panel.querySelector('video')?.pause();
          expand(false);
        };
        let media;
        if (!imageMode()) {
          const mascot = product === 'mascote_uniforme' ? window.parent.OmascoteMascotExamples?.options[0] : null;
          const crest = product === 'escudo3d' ? window.parent.document.querySelector('#escudo3dExamples [data-delivery-choice="omni"]')?.closest('article')?.querySelector('video') : null;
          const source = mascot?.videoSrc || crest?.dataset.src || video;
          if (!source) {
            panel.textContent = 'Exemplo em vídeo indisponível.';
            return;
          }
          media = document.createElement('video');
          media.controls = true;
          media.playsInline = true;
          media.preload = 'none';
          media.poster = mascot?.posterSrc || crest?.dataset.poster || poster || '';
          media.setAttribute('aria-label', `Exemplo em vídeo de ${name}`);
          media.src = source;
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
  const uploadLabels = {
    home_crest: 'Escudo A', away_crest: 'Escudo B', team_crest: 'Escudo do time',
    opponent_crest: 'Escudo adversário', player_photos: 'Foto do jogador', uniform_image: 'Uniforme',
    jersey_reference: 'Foto da camiseta', reference_layout: 'Arte de referência',
    team_photo: 'Foto do time', sponsor_logos: 'Logos dos patrocinadores'
  };
  const uploadOrder = ['player_photos', 'team_crest', 'home_crest', 'away_crest', 'opponent_crest'];
  const fixtureSeparator = /\s+(?:x|vs\.?|versus|contra|enfrenta)\s+|\s*×\s*/i;
  const months = 'janeiro|fevereiro|mar[çc]o|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro';
  const timingWords = [
    String.raw`(?:dia\s+)?(?:\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?)`,
    String.raw`(?:dia\s+)?\d{1,2}\s+de\s+(?:${months})(?:\s+de\s+\d{4})?|dia\s+\d{1,2}`,
    String.raw`hoje|amanh[ãa]|(?:(?:n[ao]|nest[ea]|pr[óo]xim[ao])\s+)?(?:domingo|segunda|ter[çc]a|quarta|quinta|sexta|s[áa]bado)(?:[-\s]feira)?(?:\s+\d{1,2})?`,
    String.raw`(?:[àa]s\s+)?(?:\d{1,2}:\d{2}(?:\s*h(?:s|rs?|oras?)?)?|\d{1,2}\s*h(?:s|rs?|oras?)?(?:\d{2})?|meia-noite|meio-dia)|[àa]s\s+\d{1,2}`
  ].join('|');
  const timingToken = String.raw`(?:(?:data(?:\s+e\s+hor[áa]rio)?|hor[áa]rio)\s*:\s*)?(?:${timingWords})(?=$|[\s.,:–—-])`;
  const timingDivider = String.raw`(?:\s*[:–—-]\s*|\s+)`;
  const leadingTiming = new RegExp(`^${timingToken}(?:${timingDivider}${timingToken})*`, 'iu');
  const trailingTiming = new RegExp(`${timingDivider}(?=${timingToken})`, 'iu');
  const championshipLabel = /^(?:campeonato|competi[çc][ãa]o|liga|torneio)\s*:\s*/i;
  const mascotLabel = /^descri[çc][ãa]o do mascote\s*:\s*/i;
  const genericCompetition = 'Futebol';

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

  const competitionWords = 'campeonato|competi[çc][ãa]o|liga|torneio';
  const phraseWords = 'frase(?: na arte)?|mensagem|subt[íi]tulo';
  const positionWords = String.raw`goleir[oa]|zagueir[oa](?:\s+central)?|lateral(?:\s+(?:direit[oa]|esquerd[oa]))?|volante|meia(?:[-\s]atacante)?|meio[-\s]campista|meio[-\s]campo|atacante|centroavante|pont[ao](?:\s+(?:direit[oa]|esquerd[oa]))?|fix[oa]|piv[ôo]|ala(?:\s+(?:direit[oa]|esquerd[oa]))?`;
  const positionInText = new RegExp(String.raw`(?:^|[\s–—-])(${positionWords})(?=$|[\s:–—-])`, 'iu');
  const numberInText = /(?:^|[\s–—-])(?:camisa\s*|n(?:[º°.]|[úu]mero)\s*|#\s*)?(\d{1,3})(?=$|[\s–—-])/iu;
  const scorePair = /(\d+)\s*(?:x|×|a|[-–—])\s*(\d+)/i;

  function splitNotes(value, aliases) {
    const pattern = Object.entries(aliases).map(([field, pattern]) => `(?<${field}>${pattern})`).join('|');
    const label = new RegExp(String.raw`(?:^|[\s,])(?:${pattern})\s*:\s*`, 'giu');
    const notes = [];
    for (const raw of value.split(/[\r\n;•]+/)) {
      const line = raw.trim().replace(/^[-–—]\s+/, '');
      if (!line) continue;
      let field = '';
      let offset = 0;
      const add = end => {
        const text = line.slice(offset, end).trim().replace(/,\s*$/, '');
        if (text) notes.push({ field, text });
      };
      for (const match of line.matchAll(label)) {
        add(match.index);
        field = Object.keys(match.groups).find(key => match.groups[key] !== undefined);
        offset = match.index + match[0].length;
      }
      add(line.length);
    }
    return notes;
  }

  function noteText(notes, field = '') {
    return notes.filter(note => note.field === field).map(note => note.text).join('\n');
  }

  function withoutToken(text, token) {
    return (text.slice(0, token.index) + ' ' + text.slice(token.index + token[0].length))
      .replace(/^[\s,:–—-]+|[\s,:–—-]+$/g, '').replace(/\s+/g, ' ');
  }

  function readPlayerText(value) {
    const notes = splitNotes(value, {
      name: 'nome(?: do jogador| do atleta)?|jogador|atleta',
      position: 'posi[çc][ãa]o|fun[çc][ãa]o|categoria',
      number: 'n[úu]mero(?: da camisa)?|camisa|n[º°.]'
    });
    const names = [];
    const unlabelled = [];
    let position = '';
    let number = '';
    for (const note of notes) {
      const parts = note.text.split(/[,|]+/).map(text => text.trim()).filter(Boolean);
      if (!parts.length) continue;
      if (!note.field) { unlabelled.push(...parts); continue; }
      const first = parts.shift();
      if (note.field === 'name') names.push(first);
      if (note.field === 'position') position = first;
      if (note.field === 'number') number = first.replace(/^(?:n[º°.]\s*)?#?\s*/i, '');
      unlabelled.push(...parts);
    }
    for (const part of unlabelled) {
      const jersey = numberInText.exec(part);
      const withoutNumber = jersey ? withoutToken(part, jersey) : part;
      const role = positionInText.exec(withoutNumber);
      if (jersey && !number) number = jersey[1];
      if (role && !position) position = role[1];
      const name = role ? withoutToken(withoutNumber, role).replace(/\s+(?:joga como|joga de|como|[ée])$/i, '') : withoutNumber;
      if (name) names.push(name);
    }
    return { name: names.length === 1 ? names[0] : '', position, number, ambiguous: names.length > 1 };
  }

  function readScore(lines) {
    for (const line of lines) {
      const scored = line.match(/^(.+?)\s+(\d+)\s*(?:x|×|a|[-–—])\s*(\d+)\s+(.+)$/i);
      if (scored) return `${scored[1]} ${scored[2]} x ${scored[3]} ${scored[4]}`;
      const stated = line.match(/^(.+?)\s+venceu\s+(.+?)\s+por\s+(\d+)\s*(?:a|x|×)\s*(\d+)\.?$/i);
      if (stated) return `${stated[1]} ${stated[3]} x ${stated[4]} ${stated[2]}`;
    }
    for (const [index, line] of lines.entries()) {
      const points = scorePair.exec(line);
      if (!points) continue;
      const remainder = withoutToken(line, points)
        .replace(/\s*(?:[-–—]\s*)?\b(?:ficou|terminou|placar|resultado)(?:\s+(?:em|final))?$/i, '');
      const fixture = [remainder, ...lines.filter((_, row) => row !== index)].find(text => fixtureSeparator.test(text));
      const teams = fixture?.split(fixtureSeparator).map(team => team.trim());
      if (teams?.length === 2 && teams.every(Boolean)) return `${teams[0]} ${points[1]} x ${points[2]} ${teams[1]}`;
    }
    const scoredTeams = lines.map(line => line.match(/^(.+?)\s+(\d+)$/)).filter(Boolean);
    if (scoredTeams.length === 2) return `${scoredTeams[0][1]} ${scoredTeams[0][2]} x ${scoredTeams[1][2]} ${scoredTeams[1][1]}`;
    return '';
  }

  function readResultText(value) {
    const notes = splitNotes(value, {
      score: 'placar|resultado|confronto|jogo', competition: competitionWords,
      headline: phraseWords, scorers: 'gols de|artilheiros|marcadores', mascot_description: 'descri[çc][ãa]o do mascote'
    });
    const lines = notes.filter(note => !note.field || note.field === 'score').map(note => note.text);
    const standaloneCompetition = lines.find(line => /^(?:copa|liga|torneio|campeonato|ta[çc]a)\s/i.test(line) &&
      !fixtureSeparator.test(line) && !scorePair.test(line));
    const structured = readScore(lines);
    return {
      score: structured || lines.join('\n'),
      competition: noteText(notes, 'competition') || standaloneCompetition || genericCompetition,
      headline: noteText(notes, 'headline'),
      scorers: noteText(notes, 'scorers').split(/[,\r\n]+/).map(part =>
        part.includes('|') ? part.trim() :
          part.trim().replace(/^(.+?)(?:\s+|\s*-\s*)(\d+)\s*(?:gols?)?$/i, '$1|$2')).filter(Boolean).join('\n'),
      mascot_description: noteText(notes, 'mascot_description')
    };
  }

  function readLineupText(value) {
    const notes = splitNotes(value, {
      matchup: 'jogo|confronto', players: 'time|jogadores|titulares|escala[çc][ãa]o',
      match_datetime: 'data(?: e hor[áa]rio)?|hor[áa]rio', competition: competitionWords,
      venue: 'local(?: do jogo)?|est[áa]dio'
    });
    const namedMatch = noteText(notes, 'matchup');
    const namedFixture = readMatchText(namedMatch);
    let matchup = namedFixture.matchup || namedMatch;
    const timing = namedFixture.match_datetime ? [namedFixture.match_datetime] : [];
    const roster = [];
    for (const { field, text } of notes) {
      if (field && field !== 'players' && field !== 'match_datetime') continue;
      if (field === 'match_datetime' || (!field && leadingTiming.test(text) && !fixtureSeparator.test(text))) timing.push(text);
      else if (!field && !matchup && fixtureSeparator.test(text)) {
        const fixture = readMatchText(text);
        matchup = fixture.matchup;
        if (fixture.match_datetime) timing.push(fixture.match_datetime);
      } else roster.push(text);
    }
    const players = roster.join('\n').split(/\r?\n/).flatMap(line => {
      const row = line.trim().replace(/^\d{1,2}[.)]\s+/, '');
      if (!row || /^(?:jogadores|titulares|escala[çc][ãa]o):?$/i.test(row)) return [];
      if (row.includes('|')) return row.split(/,\s*(?=[^,|]+\|)/);
      const player = readPlayerText(row);
      if (player.name) return [[player.name, player.position].filter(Boolean).join('|')];
      const names = [];
      for (const part of row.split(/,\s*/)) {
        const member = readPlayerText(part);
        if (member.name) names.push([member.name, member.position].filter(Boolean).join('|'));
        else if (member.position && names.length && !names.at(-1).includes('|')) names[names.length - 1] += '|' + member.position;
      }
      return names;
    }).join('\n');
    return { matchup, players, match_datetime: timing.join(', '),
      competition: noteText(notes, 'competition'), venue: noteText(notes, 'venue') };
  }

  function readCreativeText(value, mascot) {
    const field = mascot ? 'mascot_animal' : 'title';
    const extra = mascot ? 'sport_context' : 'headline';
    const notes = splitNotes(value, mascot
      ? { [field]: 'mascote|animal|descri[çc][ãa]o(?: do mascote)?', [extra]: 'cen[áa]rio|local da imagem' }
      : { [field]: 't[íi]tulo(?: da arte)?', [extra]: phraseWords });
    return { [field]: [noteText(notes, field), noteText(notes)].filter(Boolean).join('\n'), [extra]: noteText(notes, extra) };
  }

  function readMatchText(value) {
    const parts = value.split(/[\r\n,;|•]+/).map(part => part.trim()).filter(Boolean);
    const championship = parts.find(part => championshipLabel.test(part));
    const description = parts.find(part => mascotLabel.test(part));
    const match = {
      matchup: '',
      match_datetime: '',
      competition: championship?.replace(championshipLabel, '').trim() || genericCompetition,
      mascot_description: description?.replace(mascotLabel, '').trim() || ''
    };
    const details = parts.filter(part => !championshipLabel.test(part) && !mascotLabel.test(part));
    const index = details.findIndex(part => fixtureSeparator.test(part));
    if (index < 0) return match;
    const line = details[index];
    const separator = fixtureSeparator.exec(line);
    const homePart = line.slice(0, separator.index).trim();
    const awayPart = line.slice(separator.index + separator[0].length).trim();
    const prefix = leadingTiming.exec(homePart)?.[0] || '';
    const remainingHome = homePart.slice(prefix.length).trimStart().replace(/^[:–—-]\s*/, '').trim();
    const home = remainingHome || homePart;
    const suffix = trailingTiming.exec(awayPart);
    const away = suffix ? awayPart.slice(0, suffix.index).trim() : awayPart;
    const inlineAfter = suffix ? awayPart.slice(suffix.index + suffix[0].length).trim() : '';
    match.matchup = home && away ? home + ' x ' + away : '';
    match.match_datetime = [
      ...details.slice(0, index),
      remainingHome && prefix,
      inlineAfter,
      ...details.slice(index + 1)
    ].filter(Boolean).join(', ');
    return match;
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
    const contract = flow === 'contratacao';
    const singlePlayer = contract || flow === 'jogador_escudo';
    const isMascot = flow === 'mascote_uniforme';
    const isCrest = flow === 'escudo3d';
    const isLineup = flow === 'escalacao';
    const isSponsor = flow === 'patrocinador';
    const selectedMatch = matchOptions[values.photo_mode] || matchOptions['Sem foto'];
    const needsMascotDescription = values.photo_mode === 'Não tenho mascote';
    const player = readPlayer(values, contract);
    const rows = singlePlayer ? playerLines(values.players) : [];
    const playerPhotos = singlePlayer ? files.filter(file => file.field === 'player_photos') : [];
    const multiplePlayers = rows.length > 1 || playerPhotos.length > 1;
    const selectedVideo = values.futebol_gallery === 'video';
    const mascotVideo = isMascot && window.parent.OmascoteMascotExamples?.options
      .find(option => option.id === values.mascot_video_option);
    const fixedFormat = values.futebol_gallery ? (selectedVideo ? 'image_video' : 'image') :
      isCrest || isMascot ? values.delivery_mode : '';
    const [format, setFormat] = React.useState(() => document.body.dataset.testeFormat || 'image');
    const [visitorAvailable, setVisitorAvailable] = React.useState(() => window.parent.omascoteOfertaVisitanteDisponivel?.());
    const [, updatePrice] = React.useState(0);
    const delivery = fixedFormat || format;
    const incompatibleFormat = fixedFormat && fixedFormat !== format;
    const unavailable = delivery === 'image_video' && !props.canVideo && !selectedVideo;
    const [error, setError] = React.useState('');
    const [keepFirst, setKeepFirst] = React.useState(false);
    const [dataText, setDataText] = React.useState(() => draftText?.id === draft.id ? draftText.text : null);
    const container = React.useRef(null);
    const line = (label, value) => value?.trim() ? label + ': ' + value.trim() : '';
    const competition = values.competition !== genericCompetition ? line('Campeonato', values.competition) : '';
    const mascotDescription = needsMascotDescription ? line('Descrição do mascote', values.mascot_description) : '';
    let dataDefault = '';
    if (isMatch) dataDefault = [values.matchup, values.match_datetime, competition, mascotDescription].filter(Boolean).join(', ');
    if (isResult) dataDefault = [values.score, competition, mascotDescription, line('Frase', values.headline),
      ...playerLines(values.scorers).map(scorer => line('Artilheiros', scorer))].filter(Boolean).join('\n');
    if (singlePlayer) dataDefault = [line('Nome', player.name), line('Posição', player.position), line('Camisa', player.number)].filter(Boolean).join('\n');
    if (isMascot) dataDefault = [values.mascot_animal, line('Cenário', values.sport_context)].filter(Boolean).join('\n');
    if (isLineup) dataDefault = [line('Confronto', values.matchup), line('Horário', values.match_datetime), competition,
      line('Local', values.venue), values.players].filter(Boolean).join('\n');
    if (isSponsor) dataDefault = [values.title, line('Frase', values.headline)].filter(Boolean).join('\n');

    const fields = guided.visibleFields(props.fields, flow);
    const byKey = key => fields.find(field => field.key === key);
    const photoField = selectedMatch.upload
      ? { key: 'match_photo', type: 'images', maxFiles: 1, required: true, label: selectedMatch.upload }
      : null;

    React.useEffect(() => {
      const change = () => setFormat(document.body.dataset.testeFormat || 'image');
      window.addEventListener('omascote:teste-format', change);
      return () => window.removeEventListener('omascote:teste-format', change);
    }, []);
    React.useEffect(() => {
      const change = () => setVisitorAvailable(window.parent.omascoteOfertaVisitanteDisponivel?.());
      window.parent.addEventListener('omascote:visitor-offer', change);
      change();
      return () => window.parent.removeEventListener('omascote:visitor-offer', change);
    }, []);
    React.useEffect(() => {
      const change = () => updatePrice(value => value + 1);
      window.parent.addEventListener('omascote:tester-bonus', change);
      return () => window.parent.removeEventListener('omascote:tester-bonus', change);
    }, []);
    React.useEffect(() => {
      if (draft.stage !== 'collect') return;
      if (!values.sport) props.changeField('sport', 'Futebol');
      if ((isMatch || isResult) && !values.competition) props.changeField('competition', genericCompetition);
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
      if (!hasMascotDelivery(props.pendingDelivery) || mascotDelivery.id !== draft.id) return;
      const choice = mascotDelivery.mode;
      mascotDelivery = null;
      void props.confirmDelivery(choice);
    }, [props.pendingDelivery]);
    React.useEffect(() => () => {
      if (mascotDelivery?.id === draft.id) mascotDelivery = null;
    }, [draft.id]);
    React.useEffect(() => {
      const frame = requestAnimationFrame(() => {
        const form = container.current;
        if (form && !form.nextElementSibling?.matches('.lab-message')) {
          revealInConversation(form, true);
        }
      });
      return () => cancelAnimationFrame(frame);
    }, [draft.id]);

    function update(key, value) {
      setError('');
      if (values[key] !== value) props.changeField(key, value);
    }

    function updatePlayer(patch) {
      const next = { ...player, ...patch };
      const clean = part => part.replace(/[|\r\n]+/g, ' ');
      const row = contract
        ? [next.name, next.position, next.announcement, next.jersey ? 'Sim' : 'Não', next.number]
        : [next.name, next.position, next.number];
      update('players', row.map(clean).join('|'));
    }

    function changeDataText(value) {
      draftText = { id: draft.id, text: value };
      setDataText(value);
      if (singlePlayer) {
        const { name, position, number } = readPlayerText(value);
        updatePlayer({ name, position, number });
        return;
      }
      const parsed = isMatch ? readMatchText(value) : isResult ? readResultText(value) :
        isLineup ? readLineupText(value) : readCreativeText(value, isMascot);
      for (const [key, detail] of Object.entries(parsed)) {
        if (key === 'mascot_description' && !needsMascotDescription) continue;
        if (key === 'scorers' && !byKey('scorers')) continue;
        update(key, detail);
      }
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

    function attachment(field) {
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
          onClick: event => event.currentTarget.parentElement.querySelector('input[type="file"]').click()
        }, icon, label, quantity),
        input,
        removals.length ? React.cloneElement(removals.at(-1), {
          className: 'teste-remove',
          disabled: multiplePlayers && field.key === 'player_photos',
          'aria-label': (quantity ? 'Remover último anexo: ' : 'Remover anexo: ') + label
        }, h('span', { 'aria-hidden': true }, '×')) : null);
    }

    function text(field, label, placeholder) {
      return h('input', {
        key: field, 'data-field': field, 'aria-label': label, placeholder, value: values[field] || '',
        type: 'text', maxLength: 160, onChange: event => update(field, event.target.value)
      });
    }

    function select(field, label, value, options, write = next => update(field, next)) {
      return h('select', { 'data-field': field, 'aria-label': label, value, key: field,
        onChange: event => write(event.target.value) },
      options.map(([key, name]) => h('option', { value: key, key }, name)));
    }

    const uploadFields = fields.filter(field => field.type === 'images' &&
      (!isMatch || ['home_crest', 'away_crest'].includes(field.key)));
    const reference = contract ? uploadFields.find(field => field.key === 'reference_layout') : null;
    const uploadItems = [
      ...uploadOrder.map(key => uploadFields.find(field => field.key === key)).filter(Boolean),
      ...uploadFields.filter(field => !uploadOrder.includes(field.key) && field !== reference)
    ];
    if ((isMatch || isResult) && photoField) uploadItems.push(photoField);

    const textFields = {
      proximo_jogo: ['match-info', 'Dados do jogo', 'Ex.: Time A x Time B, 07/12 às 16h'],
      resultado: ['score', 'Placar do jogo', 'Ex.: Time A 2 x 1 Time B'],
      jogador_escudo: ['player-info', 'Dados do jogador', 'Ex.: Rafa Silva, meia, camisa 10'],
      contratacao: ['player-info', 'Dados do jogador', 'Ex.: Rafa Silva, meia, camisa 10'],
      mascote_uniforme: ['mascot_animal', 'Qual mascote você quer?', 'Ex.: leão com uniforme azul'],
      escalacao: ['players', 'Escalação', 'Ex.: Time A x Time B\nJoão, goleiro\nPedro, meia'],
      patrocinador: ['title', 'Título da arte', 'Ex.: Nossos patrocinadores\nFrase: Obrigado pelo apoio']
    };
    const dataField = textFields[flow];
    const artData = dataField ? h('textarea', {
      'data-teste-order-input': '', 'data-field': dataField[0], 'aria-label': dataField[1],
      rows: isLineup ? 3 : 2, maxLength: isLineup ? 4000 : isMatch ? 500 : 1200, disabled: singlePlayer && multiplePlayers,
      placeholder: dataField[2] + ((isMatch || isResult) && needsMascotDescription ? '\nDescrição do mascote: leão' : ''),
      value: dataText ?? dataDefault, onChange: event => changeDataText(event.target.value)
    }) : null;

    const details = [];
    const optional = [];
    if (contract) {
      if (!values.announcement && !selectedVideo) details.push(select('announcement', 'Tipo de anúncio', player.announcement,
        [['Contratado', 'Contratação'], ['Renovado', 'Renovação']], announcement => updatePlayer({ announcement })));
      optional.push(h('label', { className: 'teste-check', key: 'jersey_requested' },
        h('input', { type: 'checkbox', checked: player.jersey, disabled: multiplePlayers, onChange: event => {
          if (!event.target.checked) uploadParts(byKey('jersey_reference')).removals[0]?.props.onClick();
          updatePlayer({ jersey: event.target.checked });
        } }), 'Camiseta personalizada (+ R$ 2,00)'));
      if (reference) optional.push(attachment(reference));
    }
    if (isResult) {
      const mode = byKey('photo_mode');
      if (!selectedVideo && mode?.options) {
        const labels = { 'Sem foto': 'Foto opcional', Jogador: 'Foto do jogador', Time: 'Foto do time',
          Atleta: 'Foto do atleta', Equipe: 'Foto da equipe', Mascote: 'Imagem do mascote',
          'Não tenho mascote': 'Descrever um mascote' };
        optional.push(select('photo_mode', 'Foto opcional', values.photo_mode || 'Sem foto',
          mode.options.map(key => [key, labels[key] || key]), next => {
            uploadParts(photoField).removals[0]?.props.onClick();
            update('photo_mode', next);
          }));
      }
    }
    const sport = byKey('sport');
    if (!isMatch && sport?.options) optional.push(select('sport', 'Esporte', values.sport,
      sport.options.map(option => [option, option])));
    if (byKey('other_sport')) details.push(text('other_sport', 'Modalidade', 'Nome da modalidade'));
    if (!isMascot && byKey('sport_context')?.required) details.push(text('sport_context', 'Local e equipamentos', 'Descreva o local e os equipamentos'));

    function videoQuote() {
      const choices = window.parent.omascotePreviewFutebol(draft);
      if (!choices.length) throw new Error('Confira o modelo escolhido.');
      return gallery.money(choices.reduce((sum, choice) => sum + choice.cents, 0));
    }

    const bonus = window.OmascoteTesterImageBonus;
    const visitorOffer = !localStorage.getItem('omascote_token') && visitorAvailable === true
      ? { granted: true, active: true, limit: 3, remaining: 3 } : undefined;
    const imageLabel = bonus?.imagePriceLabel({
      productId: flow, draft, deliveryMode: 'image', unitPrice: props.product.price,
      regularLabel: window.parent.omascotePrecoArteChat('image'), summary: visitorOffer || bonus.getSummary()
    }) || window.parent.omascotePrecoArteChat('image');
    const price = delivery === 'image_video' ? window.parent.omascotePrecoArteChat('video') : imageLabel;
    const unavailableMessage = unavailable ? 'Este produto está disponível em Imagens.' :
      incompatibleFormat ? 'Abra o produto novamente para trocar o formato.' : '';
    const heading = contract && (values.announcement || selectedVideo)
      ? (player.announcement === 'Renovado' ? 'Renovação de jogador' : 'Contratação de jogador')
      : props.product.name;

    function send() {
      if (props.busy || props.pendingDelivery || unavailableMessage || multiplePlayers) return;
      const inputError = (isMatch && !values.matchup?.trim() && 'Informe os dois times, por exemplo Flu x Fla.') ||
        (isMatch && !values.match_datetime?.trim() && 'Acrescente a data e o horário. Pode ser em qualquer ordem.') ||
        (isResult && (!values.score?.trim() || (byKey('score')?.type === 'score' && !readScore(playerLines(values.score)))) &&
          'Informe os dois times e o placar. Pode ser em linhas separadas.') ||
        (singlePlayer && dataText !== null && readPlayerText(dataText).ambiguous && 'Informe somente um jogador neste pedido.') ||
        (singlePlayer && !player.name.trim() && 'Informe o nome do jogador.') ||
        (contract && !player.position.trim() && 'Acrescente a posição do jogador na mesma caixa.') ||
        ((isMatch || isResult) && needsMascotDescription && !values.mascot_description?.trim() &&
          'Na mesma caixa, use “Descrição do mascote:” para dizer qual personagem quer.');
      if (inputError) {
        setError(inputError);
        container.current?.querySelector('[data-teste-order-input]')?.focus();
        return;
      }
      const missingUpload = uploadItems.find(field => field.required && !files.some(file => file.field === field.key));
      if (missingUpload) {
        setError('Adicione: ' + (uploadLabels[missingUpload.key] || missingUpload.label) + '.');
        container.current?.querySelector('[data-field="' + missingUpload.key + '"] button')?.focus();
        return;
      }
      const issues = props.validate(draft);
      if (issues.length) {
        setError(issues[0]);
        return;
      }
      if (selectedVideo) {
        try { videoQuote(); }
        catch (failure) { setError(failure.message); return; }
      }
      if (mascotVideo && !mascotVideo.orderEnabled) {
        setError('Este vídeo ainda está em preparação.');
        return;
      }
      setError('');
      window.OmascoteTesterImageBonus?.recordReviewed(draft, delivery);
      if (isMascot) mascotDelivery = { id: draft.id, mode: delivery };
      void props.submit();
    }

    return h('section', { className: 'lab-form teste-form', ref: container, 'data-teste-product': flow,
      'aria-label': 'Informações para ' + props.product.name },
      h('p', { className: 'teste-heading' },
        isMatch ? ['Próximo jogo · ', h('span', { key: 'variant' }, selectedMatch.name)] : heading),
      h('span', { className: 'sr-only', 'aria-live': 'polite' }, props.saveStatus),
      draft.stage !== 'collect'
        ? h('p', { className: 'lab-submit-status', role: 'status' }, 'Enviando pedido…')
        : h('fieldset', { className: 'teste-fields', disabled: props.busy },
          uploadItems.length ? h('div', { className: 'teste-attachments' }, uploadItems.map(attachment)) : null,
          artData, ...details,
          optional.length ? h('details', { className: 'teste-optional' },
            h('summary', null, 'Opcional'), h('div', { className: 'teste-optional-fields' }, optional)) : null,
          multiplePlayers ? h('div', { className: 'teste-player-reset' },
            h('p', { className: 'teste-error', role: 'status' }, 'Este rascunho tem mais de um jogador.'),
            h('button', { type: 'button', disabled: keepFirst, onClick: () => {
              update('players', rows[0] || '');
              setKeepFirst(true);
            } }, 'Manter só o primeiro jogador')) : null,
          error || unavailableMessage ? h('p', { className: 'teste-error', role: 'alert' }, unavailableMessage || error) : null,
          h('button', { className: 'teste-send', type: 'button', disabled: !!unavailableMessage || multiplePlayers || keepFirst, onClick: send },
            'Enviar pedido', price && !unavailableMessage ? h('span', { className: 'teste-send-price' }, ' · ' + price) : null)));
  }

  mascot.Form = props => props.integrated && products.has(props.draft.flow)
    ? props.react.createElement(TestForm, { ...props, key: props.draft.id })
    : props.react.createElement(OriginalForm, props);
  mascot.testFormInstalled = true;
})();
