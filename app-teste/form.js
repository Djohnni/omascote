/* Only the test frame replaces the form presentation. The original chat still owns
   its draft, input handlers, uploads, validation, checkout and order submission. */
(() => {
  'use strict';
  const mascot = window.OmascoteGuidedMascot;
  const guided = window.OmascoteGuidedProducts;
  if (!document.body.classList.contains('teste-chat') || !mascot?.Form || !guided || mascot.testFormInstalled) return;
  const OriginalForm = mascot.Form;
  const products = new Set(['jogador_escudo', 'proximo_jogo', 'resultado']);
  const gallery = window.OmascoteFutebol;
  if (gallery?.open) {
    const openGallery = gallery.open;
    gallery.open = async (product, info, finish) => {
      if (product === 'jogador_escudo' && document.body.dataset.testeFormat === 'image') {
        // The live gallery's own "Continuar sem escolher modelo" uses this draft seed.
        finish({});
        return;
      }
      return openGallery(product, info, finish);
    };
  }

  function TestForm(props) {
    const React = props.react;
    const h = React.createElement;
    const draft = props.draft;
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
      const preferredPhoto = document.body.dataset.testePhotoMode;
      if (draft.flow === 'proximo_jogo' && preferredPhoto && (!draft.values.photo_mode || draft.values.photo_mode === 'Sem foto')) {
        props.changeField('photo_mode', preferredPhoto);
      }
    }, [draft.id]);
    React.useEffect(() => {
      const frame = requestAnimationFrame(() => {
        container.current?.closest('.lab-scroll')?.scrollTo({ top: 0, behavior: 'instant' });
      });
      return () => cancelAnimationFrame(frame);
    }, [draft.id]);

    const fields = guided.visibleFields(props.fields, draft.flow);
    const required = fields.filter(field => field.required || (field.key === 'photo_mode' && draft.flow === 'proximo_jogo'));
    const optional = fields.filter(field => !required.includes(field));
    const playerField = draft.flow === 'jogador_escudo' ? required.find(field => field.key === 'players') : null;
    const unavailable = format === 'image_video' && !props.canVideo;
    const imageLabel = window.OmascoteTesterImageBonus?.imagePriceLabel({
      productId: draft.flow,
      draft,
      deliveryMode: 'image',
      unitPrice: props.product.price,
      regularLabel: props.product.priceLabel
    }) || props.product.priceLabel;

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

    function send() {
      if (props.busy || props.pendingDelivery || unavailable) return;
      const issues = props.validate(draft);
      if (issues.length) {
        setError(issues[0]);
        const field = fields.find(item => issues[0].includes(item.label));
        if (field) container.current?.querySelector('[data-field="' + field.key + '"]')?.scrollIntoView({ block: 'nearest' });
        return;
      }
      setError('');
      window.OmascoteTesterImageBonus?.recordReviewed(draft, format);
      // Keep the real delivery confirmation and the existing authenticated order bridge.
      void props.submit();
    }

    return h('section', { className: 'lab-form teste-form', ref: container, 'aria-label': 'Informações para ' + props.product.name },
      h('strong', { className: 'teste-form-title' }, props.product.name),
      h('span', { className: 'sr-only', 'aria-live': 'polite' }, props.saveStatus),
      draft.stage !== 'collect'
        ? h('p', { className: 'lab-submit-status', role: 'status' }, 'Enviando pedido…')
        : h('fieldset', { className: 'teste-fields', disabled: props.busy },
          ...required.map(field => fieldView(field, field === playerField ? 'required' : '')),
          optional.length || playerField ? h('fieldset', { className: 'teste-optional' },
            h('legend', null, 'Opcional'), ...optional.map(field => fieldView(field)),
            playerField ? fieldView(playerField, 'optional') : null) : null,
          (error || unavailable) ? h('p', { className: 'teste-error', role: 'alert' },
            unavailable ? 'Este produto está disponível em Imagens.' : error) : null,
          h('p', { className: 'teste-price' },
            format === 'image_video' && !unavailable ? 'Imagem + vídeo · ' + props.videoPrice : 'Imagem · ' + imageLabel),
          h('button', { className: 'teste-send', type: 'button', disabled: unavailable, onClick: send }, 'Enviar pedido'),
          h(guided.PurchaseSafety, { React })));
  }

  mascot.Form = props => props.integrated && products.has(props.draft.flow) && !props.draft.values.futebol_gallery
    ? props.react.createElement(TestForm, { ...props, key: props.draft.id })
    : props.react.createElement(OriginalForm, props);
  mascot.testFormInstalled = true;
})();
