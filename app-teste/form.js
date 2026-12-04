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
  const products = new Set(['jogador_escudo', 'proximo_jogo', 'resultado', 'mascote_uniforme',
    'escudo3d', 'contratacao', 'escalacao', 'patrocinador']);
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
  const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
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

  function readResultText(value) {
    const parts = value.split(/[\r\n,;|•]+/).map(part => part.trim()).filter(Boolean);
    const championship = parts.find(part => championshipLabel.test(part));
    const line = parts.find(part => !championshipLabel.test(part)) || '';
    const score = line.match(/^(.+?)\s+(\d+)\s*(?:x|×|a|-)\s*(\d+)\s+(.+)$/i);
    const stated = line.match(/^(.+?)\s+venceu\s+(.+?)\s+por\s+(\d+)\s+a\s+(\d+)\.?$/i);
    return {
      score: score ? `${score[1]} ${score[2]} x ${score[3]} ${score[4]}` :
        stated ? `${stated[1]} ${stated[3]} x ${stated[4]} ${stated[2]}` : line,
      competition: championship?.replace(championshipLabel, '').trim() || genericCompetition
    };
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

  function openTypedAnnouncement(event, composer) {
    const entry = composer?.querySelector('textarea');
    if (!entry || composer.querySelector('button[type="submit"]')?.disabled !== false) return;
    const value = entry.value.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase().trim().replace(/[.!?]+$/, '').replace(/\s+/g, ' ');
    const intent = /^(?:(?:eu )?quero (?:fazer )?(?:uma )?)?(renovacao|renovar|contratacao|contratar)(?: (?:de |do |um )?jogador)?$/.exec(value);
    if (!intent) return;
    const request = new CustomEvent('omascote:teste-open-announcement', {
      detail: intent[1].startsWith('renov') ? 'Renovado' : 'Contratado', cancelable: true
    });
    if (window.dispatchEvent(request)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(entry, '');
    entry.dispatchEvent(new Event('input', { bubbles: true }));
  }

  document.addEventListener('submit', event => openTypedAnnouncement(event, event.target.closest('form.composer')), true);
  document.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && event.target instanceof HTMLTextAreaElement) {
      openTypedAnnouncement(event, event.target.closest('form.composer'));
    }
  }, true);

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
    const delivery = fixedFormat || format;
    const incompatibleFormat = fixedFormat && fixedFormat !== format;
    const unavailable = delivery === 'image_video' && !props.canVideo && !selectedVideo;
    const [error, setError] = React.useState('');
    const [keepFirst, setKeepFirst] = React.useState(false);
    const [gameText, setGameText] = React.useState(null);
    const container = React.useRef(null);
    const gameDefault = [
      isResult ? values.score : values.matchup,
      isMatch ? values.match_datetime : '',
      values.competition && values.competition !== genericCompetition ? 'Campeonato: ' + values.competition : '',
      isMatch && needsMascotDescription && values.mascot_description
        ? 'Descrição do mascote: ' + values.mascot_description : ''
    ].filter(Boolean).join(', ');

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
        container.current?.closest('.lab-scroll')?.scrollTo({ top: 0, behavior: 'instant' });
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

    function changeGameText(value) {
      setGameText(value);
      for (const [key, detail] of Object.entries(isMatch ? readMatchText(value) : readResultText(value))) {
        if (key === 'mascot_description' && !needsMascotDescription) continue;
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

    function text(field, label, placeholder = label, options = {}) {
      const { multiline, value = values[field] || '', write = next => update(field, next), inputMode, disabled } = options;
      return h(multiline ? 'textarea' : 'input', {
        key: field, 'data-field': field, 'aria-label': label, placeholder, value, inputMode, disabled,
        ...(multiline ? { rows: 2, maxLength: 2500 } : { type: 'text', maxLength: 160 }),
        onChange: event => write(event.target.value)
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

    let game = null;
    if (isMatch || isResult) {
      game = h('textarea', {
        'data-teste-match-input': isMatch ? '' : undefined, 'data-field': isResult ? 'score' : 'match-info',
        'aria-label': isResult ? 'Placar do jogo' : 'Dados do jogo', rows: 2, maxLength: 500,
        placeholder: isResult ? 'Ex.: Time A 2 x 1 Time B' : 'Ex.: Time A x Time B, 07/12 às 16h' +
          (needsMascotDescription ? '\nDescrição do mascote: leão' : ''),
        value: gameText ?? gameDefault, onChange: event => changeGameText(event.target.value)
      });
    }

    const details = [];
    const optional = [];
    if (singlePlayer) {
      details.push(h('div', { className: 'teste-player-data', key: 'player-data' },
        text('player_name', 'Nome do jogador', 'Nome do jogador', {
          value: player.name, disabled: multiplePlayers, write: name => updatePlayer({ name })
        }),
        contract ? text('player_position', 'Posição do jogador', 'Ex.: atacante', {
          value: player.position, disabled: multiplePlayers, write: position => updatePlayer({ position })
        }) : null));
      if (!contract) optional.push(text('player_position', 'Posição do jogador (opcional)', 'Posição (opcional)', {
        value: player.position, disabled: multiplePlayers, write: position => updatePlayer({ position })
      }));
      optional.push(text('player_number', 'Número da camisa (opcional)', 'Nº da camisa', {
        inputMode: 'numeric', value: player.number, disabled: multiplePlayers, write: number => updatePlayer({ number })
      }));
    }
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
      if (needsMascotDescription) details.push(text('mascot_description', 'Descrição do mascote', 'Ex.: leão com uniforme azul'));
      optional.push(text('headline', 'Frase na arte (opcional)', 'Frase na arte'));
      if (byKey('scorers')) optional.push(text('scorers', 'Artilheiros (opcional)', 'Ex.: Rafael | 2', { multiline: true }));
    }
    if (isMascot) {
      details.push(text('mascot_animal', 'Qual mascote você quer?', 'Ex.: leão com uniforme azul'));
      if (!byKey('sport_context')?.required) optional.push(
        text('sport_context', 'Cenário do mascote (opcional)', 'Ex.: no estádio, à noite'));
    }
    if (flow === 'escalacao') {
      details.push(text('matchup', 'Confronto', 'Ex.: Time A x Time B'),
        text('players', 'Escalação', 'Cole os jogadores, um por linha. Ex.: Rafael | atacante', { multiline: true }));
      optional.push(text('match_datetime', 'Data e horário', 'Ex.: 07/12 às 16h'),
        text('competition', 'Campeonato'), text('venue', 'Local do jogo'));
    }
    if (flow === 'patrocinador') {
      details.push(text('title', 'Título da arte', 'Ex.: Nossos patrocinadores'));
      optional.push(text('headline', 'Frase na arte (opcional)', 'Frase na arte'));
    }
    const sport = byKey('sport');
    if (!isMatch && sport?.options) optional.push(select('sport', 'Esporte', values.sport,
      sport.options.map(option => [option, option])));
    if (byKey('other_sport')) details.push(text('other_sport', 'Modalidade', 'Nome da modalidade'));
    if (byKey('sport_context')?.required) details.push(text('sport_context', 'Local e equipamentos', 'Descreva o local e os equipamentos'));

    function videoQuote() {
      const choices = window.parent.omascotePreviewFutebol(draft);
      if (!choices.length) throw new Error('Confira o modelo escolhido.');
      return gallery.money(choices.reduce((sum, choice) => sum + choice.cents, 0));
    }

    let videoPrice = props.videoPrice;
    if (selectedVideo) {
      try { videoPrice = videoQuote(); }
      catch { videoPrice = ''; }
    } else if (mascotVideo) videoPrice = money.format(mascotVideo.price);
    else if (isCrest && values.video_model === 'omni') videoPrice = money.format(19.9);

    const imageLabel = window.OmascoteTesterImageBonus?.imagePriceLabel({
      productId: flow, draft, deliveryMode: 'image', unitPrice: props.product.price, regularLabel: props.product.priceLabel
    }) || props.product.priceLabel;
    const imagePrice = contract && player.jersey && imageLabel !== 'GRÁTIS'
      ? money.format(props.product.price + 2) : imageLabel.replace(/\s+por jogador$/i, '');
    const price = delivery === 'image_video' ? videoPrice.replace(/\s+por jogador$/i, '') : imagePrice;
    const unavailableMessage = unavailable ? 'Este produto está disponível em Imagens.' :
      incompatibleFormat ? 'Abra o produto novamente para trocar o formato.' : '';
    const heading = contract && (values.announcement || selectedVideo)
      ? (player.announcement === 'Renovado' ? 'Renovação de jogador' : 'Contratação de jogador')
      : props.product.name;

    function send() {
      if (props.busy || props.pendingDelivery || unavailableMessage || multiplePlayers) return;
      if (isMatch && (!values.matchup?.trim() || !values.match_datetime?.trim())) {
        setError(!values.matchup?.trim() ? 'Informe os dois times, por exemplo Flu x Fla.' :
          'Acrescente a data e o horário. Pode ser em qualquer ordem.');
        container.current?.querySelector('[data-teste-match-input]')?.focus();
        return;
      }
      if (singlePlayer && (!player.name.trim() || (contract && !player.position.trim()))) {
        const missingName = !player.name.trim();
        setError(missingName ? 'Informe o nome do jogador.' : 'Informe a posição do jogador.');
        container.current?.querySelector('[data-field="' + (missingName ? 'player_name' : 'player_position') + '"]')?.focus();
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
          game, ...details,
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
