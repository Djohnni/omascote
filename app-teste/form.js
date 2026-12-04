/* Only the test frame replaces the form presentation. The original chat still owns
   its draft, input handlers, uploads, validation, checkout and order submission. */
(() => {
  'use strict';
  const mascot = window.OmascoteGuidedMascot;
  const guided = window.OmascoteGuidedProducts;
  if (!document.body.classList.contains('teste-chat') || !mascot?.Form || !guided || mascot.testFormInstalled) return;
  const OriginalForm = mascot.Form;
  const products = new Set(['jogador_escudo', 'proximo_jogo', 'resultado']);
  const matchOptions = {
    Mascote: { name: 'Com mascote', upload: 'Imagem do mascote' },
    Jogador: { name: 'Com jogador', upload: 'Foto do jogador' },
    Time: { name: 'Com o time', upload: 'Foto do time' },
    Atleta: { name: 'Com atleta', upload: 'Foto do atleta' },
    Equipe: { name: 'Com a equipe', upload: 'Foto da equipe' },
    'Não tenho mascote': { name: 'Com mascote' },
    'Sem foto': { name: 'Só escudos' }
  };
  const matchCrests = { home_crest: 'Escudo A', away_crest: 'Escudo B' };
  const fixtureSeparator = /\s+(?:x|×|vs\.?|versus)\s+/i;
  const inlineDate = /(?:\s+|\s*[-–—]\s+)(?=(?:\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[/-]\d{1,2}|\d{1,2}\s+de\s+\p{L}+|hoje\b|amanh[ãa]\b|(?:segunda|ter[çc]a|quarta|quinta|sexta|s[áa]bado|domingo)\b|dia\s+\d))/iu;
  const championshipLabel = /^(?:campeonato|competi[çc][ãa]o|liga|torneio)\s*:\s*/i;
  const mascotLabel = /^descri[çc][ãa]o do mascote\s*:\s*/i;
  const genericCompetition = 'Futebol';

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
    const home = line.slice(0, separator.index).trim();
    const awayPart = line.slice(separator.index + separator[0].length);
    const following = details.slice(index + 1);
    const date = inlineDate.exec(awayPart);
    const away = date ? awayPart.slice(0, date.index).trim() : awayPart.trim();
    const inlineTime = date ? awayPart.slice(date.index + date[0].length).trim() : '';
    match.matchup = home && away ? home + ' x ' + away : '';
    match.match_datetime = [inlineTime, ...following].filter(Boolean).join(', ');
    return match;
  }

  const gallery = window.OmascoteFutebol;
  if (gallery?.open) {
    const openGallery = gallery.open;
    gallery.open = async (product, info, finish) => {
      const photo = product === 'proximo_jogo' ? document.body.dataset.testePhotoMode : '';
      const finishSelection = seed => {
        if (photo) {
          delete document.body.dataset.testePhotoMode;
          window.dispatchEvent(new Event('omascote:teste-match-consumed'));
          finish({ ...seed, photo_mode: photo });
        } else {
          finish(seed);
        }
      };
      if (document.body.dataset.testeFormat === 'image') {
        // Use the official gallery's default flow, with the photo variant chosen in the chat.
        finishSelection({});
        return;
      }
      return openGallery(product, info, finishSelection);
    };
  }

  function TestForm(props) {
    const React = props.react;
    const h = React.createElement;
    const draft = props.draft;
    const isMatch = draft.flow === 'proximo_jogo';
    const selectedMatch = matchOptions[draft.values.photo_mode] || matchOptions['Sem foto'];
    const needsMascotDescription = draft.values.photo_mode === 'Não tenho mascote';
    const [matchText, setMatchText] = React.useState(() => [
      draft.values.matchup,
      draft.values.match_datetime,
      draft.values.competition && draft.values.competition !== genericCompetition
        ? 'Campeonato: ' + draft.values.competition : '',
      needsMascotDescription && draft.values.mascot_description
        ? 'Descrição do mascote: ' + draft.values.mascot_description : ''
    ].filter(Boolean).join(', '));
    const [format, setFormat] = React.useState(() => document.body.dataset.testeFormat || 'image');
    const [error, setError] = React.useState('');
    const [allSports, showAllSports] = React.useState(false);
    const container = React.useRef(null);
    React.useEffect(() => {
      const change = () => setFormat(document.body.dataset.testeFormat || 'image');
      window.addEventListener('omascote:teste-format', change);
      return () => window.removeEventListener('omascote:teste-format', change);
    }, []);
    React.useEffect(() => {
      if (!isMatch) return;
      if (!draft.values.sport) props.changeField('sport', 'Futebol');
      if (!draft.values.competition) props.changeField('competition', genericCompetition);
    }, [draft.id]);
    React.useEffect(() => {
      const frame = requestAnimationFrame(() => {
        container.current?.closest('.lab-scroll')?.scrollTo({ top: 0, behavior: 'instant' });
      });
      return () => cancelAnimationFrame(frame);
    }, [draft.id]);

    const fields = guided.visibleFields(props.fields, draft.flow);
    const required = isMatch ? fields.filter(field => Object.hasOwn(matchCrests, field.key)) :
      fields.filter(field => field.required);
    // The original UI groups this upload with the version selector. Use its file
    // renderer directly so the customer can attach and remove the photo independently.
    if (isMatch && selectedMatch.upload) required.push({
      key: 'match_photo', type: 'images', maxFiles: 1, required: true, label: selectedMatch.upload
    });
    const optional = isMatch ? [] : fields.filter(field => !required.includes(field));
    const playerField = draft.flow === 'jogador_escudo' ? required.find(field => field.key === 'players') : null;
    const selectedVideo = isMatch && draft.values.futebol_gallery === 'video';
    const delivery = selectedVideo ? 'image_video' : format;
    const incompatibleFormat = selectedVideo && format !== delivery;
    const unavailable = delivery === 'image_video' && !props.canVideo;
    const imageLabel = window.OmascoteTesterImageBonus?.imagePriceLabel({
      productId: draft.flow,
      draft,
      deliveryMode: 'image',
      unitPrice: props.product.price,
      regularLabel: props.product.priceLabel
    }) || props.product.priceLabel;

    function changeMatchText(value) {
      setMatchText(value);
      setError('');
      for (const [key, detail] of Object.entries(readMatchText(value))) {
        if (key === 'mascot_description' && !needsMascotDescription) continue;
        if (draft.values[key] !== detail) props.changeField(key, detail);
      }
    }

    function videoQuote() {
      if (!selectedVideo) return null;
      const choices = window.parent.omascotePreviewFutebol(draft);
      if (!choices.length) throw new Error('Confira o modelo escolhido.');
      return gallery.money(choices.reduce((sum, choice) => sum + choice.cents, 0));
    }

    let videoPrice = props.videoPrice;
    if (selectedVideo) {
      try { videoPrice = videoQuote(); }
      catch { videoPrice = ''; }
    }

    function fieldView(field, playerPart = '') {
      const attached = draft.files.some(file => file.field === field.key || (field.key === 'photo_mode' && file.field === 'match_photo'));
      const compactSport = field.key === 'sport' && Array.isArray(field.options) && !allSports;
      const presentation = compactSport ? { ...field, options: field.options.filter(option =>
        ['Futebol', 'Futsal', 'Vôlei', draft.values.sport].includes(option)) } : field;
      return h('div', { className: 'teste-field', key: field.key + playerPart, 'data-field': field.key,
        'data-attached': String(attached), 'data-player-part': playerPart || undefined },
        playerPart === 'optional' ? null : h('div', { className: 'teste-label' }, field.label),
        props.renderField(presentation),
        compactSport ? h('button', { className: 'teste-text-action', type: 'button', onClick: () => showAllSports(true) }, 'Outro esporte') : null,
        attached ? h('span', { className: 'teste-attached', role: 'status' }, 'Arquivo adicionado') : null);
    }

    function matchAttachment(field) {
      const label = matchCrests[field.key] || field.label;
      const upload = props.renderField({ ...field, label });
      const [picker, thumbnails] = React.Children.toArray(upload?.props.children);
      const [imageIcon, , input] = React.Children.toArray(picker?.props.children);
      if (input?.type !== 'input' || input.props.type !== 'file') return fieldView(field);

      // Keep the original file handlers and show the existing remove action in the chip.
      const [preview] = React.Children.toArray(thumbnails?.props.children);
      const remove = React.Children.toArray(preview?.props.children).find(child => child.type === 'button');
      const attached = draft.files.some(file => file.field === field.key);
      const icon = matchCrests[field.key]
        ? h('svg', { viewBox: '0 0 24 24', 'aria-hidden': true, fill: 'none', stroke: 'currentColor', strokeWidth: 1.8 },
          h('path', { d: 'M12 22s8-3.2 8-10V5c-3.5 0-6-1.8-8-3-2 1.2-4.5 3-8 3v7c0 6.8 8 10 8 10Z' }))
        : imageIcon;

      return h('div', { className: 'teste-field teste-match-attachment', key: field.key,
        'data-field': field.key, 'data-attached': String(attached) },
      h('button', {
        className: 'upload-button', type: 'button',
        'aria-label': attached ? label + ' (anexado, toque para trocar)' : label,
        onClick: event => event.currentTarget.parentElement.querySelector('input[type="file"]').click()
      }, icon, label),
      input,
      remove ? React.cloneElement(remove, { className: 'teste-match-remove', 'aria-label': 'Remover anexo: ' + label },
        h('span', { 'aria-hidden': true }, '×')) : null);
    }

    function send() {
      if (props.busy || props.pendingDelivery || unavailable || incompatibleFormat) return;
      if (isMatch && (!draft.values.matchup?.trim() || !draft.values.match_datetime?.trim())) {
        setError('Informe os dois times, a data e o horário na caixa acima.');
        container.current?.querySelector('[data-teste-match-input]')?.focus();
        return;
      }
      if (isMatch && selectedMatch.upload && !draft.files.some(file => file.field === 'match_photo')) {
        setError('Envie o anexo: ' + selectedMatch.upload + '.');
        container.current?.querySelector('[data-field="match_photo"]')?.scrollIntoView({ block: 'nearest' });
        return;
      }
      const issues = props.validate(draft);
      if (issues.length) {
        setError(issues[0]);
        const field = fields.find(item => issues[0].includes(item.label));
        if (field) container.current?.querySelector('[data-field="' + field.key + '"]')?.scrollIntoView({ block: 'nearest' });
        return;
      }
      if (selectedVideo) {
        try { videoQuote(); }
        catch (failure) { setError(failure.message); return; }
      }
      setError('');
      window.OmascoteTesterImageBonus?.recordReviewed(draft, delivery);
      // Keep the real delivery confirmation and the existing authenticated order bridge.
      void props.submit();
    }

    const price = delivery === 'image_video' && !unavailable ? videoPrice : imageLabel;
    return h('section', { className: 'lab-form teste-form' + (isMatch ? ' teste-form--match' : ''),
      ref: container, 'aria-label': 'Informações para ' + props.product.name },
      isMatch
        ? h('p', { className: 'teste-match-heading' }, 'Próximo jogo · ', h('span', null, selectedMatch.name))
        : h('strong', { className: 'teste-form-title' }, props.product.name),
      h('span', { className: 'sr-only', 'aria-live': 'polite' }, props.saveStatus),
      draft.stage !== 'collect'
        ? h('p', { className: 'lab-submit-status', role: 'status' }, 'Enviando pedido…')
        : h('fieldset', { className: 'teste-fields', disabled: props.busy },
          isMatch ? h(React.Fragment, null,
            h('div', { className: 'teste-match-attachments' }, required.map(matchAttachment)),
            h('textarea', {
              'data-teste-match-input': '', 'aria-label': 'Dados do jogo', rows: 2, maxLength: 500,
              placeholder: 'Ex.: Time A x Time B, 07/12 às 16h' +
                (needsMascotDescription ? '\nDescrição do mascote: leão' : ''),
              value: matchText, onChange: event => changeMatchText(event.target.value)
            })) : required.map(field => fieldView(field, field === playerField ? 'required' : '')),
          optional.length || playerField ? h('fieldset', { className: 'teste-optional' },
            h('legend', null, 'Opcional'), ...optional.map(field => fieldView(field)),
            playerField ? fieldView(playerField, 'optional') : null) : null,
          (error || unavailable || incompatibleFormat) ? h('p', { className: 'teste-error', role: 'alert' },
            unavailable ? 'Este produto está disponível em Imagens.' :
              incompatibleFormat ? 'Escolha novamente o produto para trocar o formato.' : error) : null,
          isMatch ? null : h('p', { className: 'teste-price' },
            delivery === 'image_video' && !unavailable ? ['Imagem + vídeo', videoPrice].filter(Boolean).join(' · ') : 'Imagem · ' + imageLabel),
          h('button', { className: 'teste-send', type: 'button', disabled: unavailable || incompatibleFormat, onClick: send },
            'Enviar pedido', isMatch && price && !unavailable ? h('span', { className: 'teste-send-price' }, ' · ' + price) : null),
          isMatch ? null : h(guided.PurchaseSafety, { React })));
  }

  mascot.Form = props => props.integrated && products.has(props.draft.flow) &&
    (props.draft.flow === 'proximo_jogo' || !props.draft.values.futebol_gallery)
    ? props.react.createElement(TestForm, { ...props, key: props.draft.id })
    : props.react.createElement(OriginalForm, props);
  mascot.testFormInstalled = true;
})();
