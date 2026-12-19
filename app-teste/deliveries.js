(() => {
  'use strict';
  const storageKey = 'omascote_test_chat_orders_v1';
  const validId = /^[a-zA-Z0-9_-]{1,120}$/;
  const pollMs = 10000;
  const estimates = { image: 50000, image_video: 200000 };
  const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const firstImageMedia = '/media/primeira-arte/espera-primeira-imagem';

  function restoreOrders() {
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey) || '[]');
      return saved.filter(order => validId.test(order?.id || '') && Number.isFinite(order.createdAt)).slice(-20);
    } catch {
      return [];
    }
  }

  window.createTestDeliveries = () => {
    const orders = new Map(restoreOrders().map(order => [order.id, order]));
    const auth = () => localStorage.getItem('omascote_token') || '';
    let app, view, token, request, poll, recoveredFor, progressTimer, firstImageId;

    function mount(doc) {
      if (view?.doc === doc) return;
      view?.observer.disconnect();
      view?.companions.forEach(companion => companion.dispose());
      const observer = new MutationObserver(render);
      view = { doc, observer, cards: new Map(), companions: new Map() };
      observer.observe(doc.body, {
        childList: true, subtree: true, attributes: true,
        attributeFilter: ['data-teste-order-ids', 'data-teste-conversation-start', 'data-teste-conversation-end']
      });
      render();
    }

    function anchors(doc) {
      const exact = new Map();
      const legacy = [];
      let discovered = false;
      for (const conversation of doc.querySelectorAll('.lab-scroll[data-teste-conversation-start], .lab-history-messages[data-teste-conversation-start]')) {
        const start = Date.parse(conversation.dataset.testeConversationStart);
        const end = Date.parse(conversation.dataset.testeConversationEnd) || Infinity;
        const unlinked = [];
        for (const message of conversation.querySelectorAll(':scope > [data-teste-order-message]')) {
          const ids = message.dataset.testeOrderIds?.split(' ').filter(id => validId.test(id)) || [];
          if (!ids.length) unlinked.push(message);
          for (const id of ids) {
            exact.set(id, message);
            if (!orders.has(id)) {
              orders.set(id, { id, createdAt: Date.now() });
              discovered = true;
            }
          }
        }
        // Before IDs were saved with orders, there was at most one confirmation per conversation.
        if (unlinked.length === 1 && Number.isFinite(start)) legacy.push({ start, end, message: unlinked[0] });
      }
      if (discovered) void refresh();
      return { exact, legacy };
    }

    function attach(card, anchor, order, showCompanion) {
      let list = anchor.querySelector(':scope > .teste-deliveries');
      if (!list) {
        list = anchor.ownerDocument.createElement('section');
        list.className = 'teste-deliveries';
        list.setAttribute('aria-label', 'Detalhes deste pedido');
        anchor.append(list);
      }
      let companion = view.companions.get(order.id);
      if (showCompanion && !companion) {
        companion = createCompanion(order);
        view.companions.set(order.id, companion);
      }
      const target = showCompanion ? companion.row : list;
      if (target !== list && target.parentNode !== list) list.append(target);
      if (card.item.parentNode !== target) {
        if (showCompanion) target.prepend(card.item);
        else if (companion?.row.parentNode === list) list.insertBefore(card.item, companion.row);
        else list.append(card.item);
      }
      if (!showCompanion && companion) removeCompanion(order.id);
    }

    function removeCompanion(id) {
      const companion = view.companions.get(id);
      if (!companion) return;
      companion.dispose();
      companion.row.remove();
      view.companions.delete(id);
    }

    function createCompanion(order) {
      const { doc } = view;
      const row = doc.createElement('div');
      row.className = 'teste-first-image-pair';
      const panel = doc.createElement('div');
      panel.className = 'teste-first-image-video';
      const presentation = doc.createElement('video');
      presentation.src = firstImageMedia + '.mp4?v=mc-1912';
      presentation.poster = firstImageMedia + '.jpg?v=mc-1912';
      presentation.preload = 'none';
      presentation.playsInline = true;
      presentation.controls = true;
      presentation.setAttribute('aria-label', 'Vídeo enquanto sua primeira imagem fica pronta');
      const win = doc.defaultView;
      const autoPlay = !win.matchMedia('(prefers-reduced-motion: reduce)').matches && !win.navigator.connection?.saveData;
      panel.append(presentation);
      const example = win.OmascoteTestCatalog?.arenaSample?.(order.product,order.variant) || win.OmascoteTestCatalog?.videoExample(order.product) ||
        win.OmascoteTestCatalog?.videoExample('escudo3d');
      const dialog = doc.createElement('dialog');
      dialog.className = 'teste-first-image-example';
      dialog.setAttribute('aria-label', 'Exemplo em vídeo');
      const sample = doc.createElement('video');
      if (example?.video) {
        const open = doc.createElement('button');
        open.type = 'button';
        open.textContent = 'Ver exemplo';
        const close = doc.createElement('button');
        close.type = 'button';
        close.textContent = 'Voltar à imagem';
        sample.controls = true;
        sample.playsInline = true;
        sample.preload = 'none';
        if (example.poster) sample.poster = example.poster;
        sample.setAttribute('aria-label', 'Exemplo em vídeo');
        dialog.append(sample, close);
        open.addEventListener('click', () => {
          presentation.pause();
          dialog.showModal();
          sample.src = example.video;
          void sample.play().catch(() => {});
          window.OmascoteCampaign?.track('galeria', { produto:order.product, formato:'image_video', alvo:'espera_imagem' });
        });
        close.addEventListener('click', () => dialog.close());
        dialog.addEventListener('close', () => {
          sample.pause();
          sample.removeAttribute('src');
          sample.load();
        });
        sample.addEventListener('play', () => {
          window.OmascoteCampaign?.track('exemplo_video', { produto:order.product, formato:'image_video' },
            { once:'exemplo_espera:' + order.id });
        });
        panel.append(open, dialog);
      }
      row.append(panel);
      let attempted = false;
      let inView = false;
      const observer = new win.IntersectionObserver(([entry]) => {
        inView = entry.isIntersecting;
        if (!inView) {
          if (presentation.readyState >= presentation.HAVE_CURRENT_DATA) presentation.pause();
        } else if (autoPlay && !attempted && entry.intersectionRatio >= .25) {
          attempted = true;
          // When audible autoplay is blocked, the native controls can play from the start.
          void presentation.play().then(() => {
            if (!inView) presentation.pause();
          }, error => {
            if (error.name === 'AbortError') attempted = false;
          });
        }
      }, { threshold:.25 });
      observer.observe(presentation);
      return { row, dispose() {
        inView = false;
        observer.disconnect();
        presentation.pause();
        sample.pause();
        if (dialog.open) dialog.close();
      } };
    }

    function previewUrl(value) {
      if (!value) return '';
      try {
        const url = new URL(value, location.origin);
        return url.protocol === 'https:' || (url.protocol === 'http:' && url.origin === location.origin) ? url.href : '';
      } catch {
        return '';
      }
    }

    async function download(order, video, card) {
      if (auth() !== token) {
        void refresh();
        return;
      }
      if (order.paymentPending || card.busy || !order.imageReady || (video && !order.videoReady)) return;
      card.busy = true;
      card.imageButton.disabled = card.videoButton.disabled = true;
      card.feedback.textContent = 'Preparando download…';
      const action = video
        ? (order.approved ? app.baixarVideoPedido : app.aprovarEBaixarVideoPedido)
        : (order.approved ? app.baixarPedido : app.aprovarPedido);
      try {
        const started = await action(order.id);
        if (started) order.approved = true;
        card.feedback.textContent = started ? '' : 'Toque novamente para baixar.';
      } catch {
        card.feedback.textContent = 'Não foi possível baixar. Tente novamente.';
      } finally {
        card.busy = false;
        card.imageButton.disabled = card.videoButton.disabled = false;
      }
    }

    function createCard(order) {
      const { doc } = view;
      const item = doc.createElement('article');
      item.className = 'teste-delivery';
      const image = doc.createElement('img');
      image.alt = 'Miniatura da sua arte';
      image.decoding = 'async';
      image.referrerPolicy = 'no-referrer';
      image.hidden = true;
      const fallback = doc.createElement('span');
      fallback.textContent = 'Baixar imagem';
      const icon = doc.createElement('span');
      icon.className = 'teste-delivery-icon';
      icon.textContent = '↓';
      icon.setAttribute('aria-hidden', 'true');
      const imageButton = doc.createElement('button');
      imageButton.type = 'button';
      imageButton.className = 'teste-delivery-thumb';
      imageButton.setAttribute('aria-label', 'Baixar imagem');
      imageButton.append(image, fallback, icon);
      image.addEventListener('load', () => { image.hidden = false; fallback.hidden = true; });
      image.addEventListener('error', () => { image.hidden = true; fallback.hidden = false; });
      const videoButton = doc.createElement('button');
      videoButton.type = 'button';
      videoButton.className = 'teste-delivery-video';
      videoButton.textContent = '↓ Baixar vídeo';
      const feedback = doc.createElement('p');
      feedback.className = 'teste-delivery-feedback';
      feedback.setAttribute('role', 'status');
      item.append(imageButton, videoButton, feedback);
      const card = { item, image, fallback, imageButton, videoButton, feedback, kind: 'art' };
      imageButton.addEventListener('click', () => void download(order, false, card));
      videoButton.addEventListener('click', () => void download(order, true, card));
      return card;
    }

    function createPaymentCard(order, doc, protectedArt = false) {
      const item = doc.createElement('article');
      item.className = 'teste-delivery teste-payment';
      if (!order.clip) {
        const text = doc.createElement('p');
        text.textContent = protectedArt ? 'Sua prévia está pronta. Libere a imagem sem marca.' : 'Pague com Pix para iniciar a criação.';
        item.append(text);
      }
      const pay = doc.createElement('button');
      pay.type = 'button';
      pay.className = 'teste-pay';
      const feedback = doc.createElement('p');
      feedback.className = 'teste-delivery-feedback';
      feedback.setAttribute('role', 'status');
      item.append(pay, feedback);
      const card = { item, pay, kind: protectedArt ? 'preview' : 'pix' };
      if (protectedArt) {
        item.classList.add('teste-protected-art');
        const open = doc.createElement('button');
        open.type = 'button';
        open.className = 'teste-open-preview';
        const image = doc.createElement('img');
        image.draggable = false;
        image.referrerPolicy = 'no-referrer';
        image.alt = 'Prévia com marca d’água';
        open.addEventListener('contextmenu', event => event.preventDefault());
        open.append(image);
        if (order.clip) {
          open.classList.add('teste-play-preview');
          open.setAttribute('aria-label', order.narrated ? 'Assistir à prévia com som' : 'Assistir à prévia');
          pay.classList.add('teste-unlock-clip');
          card.offer = app.OmascoteVideoPreview?.register(order.id, order.paymentAmount, item,
            () => order.paymentPending && auth() === order.paymentCredential);
        } else open.append(doc.createTextNode('Ampliar prévia'));
        open.addEventListener('click', () => {
          if (auth() === order.paymentCredential && order.paymentPending) app.abrirPreviaProtegida(order.preview, order.clip, card.offer);
        });
        item.prepend(open);
        card.image = image;
        card.methods = [];
        for (const [method, title] of [['credito','Usar 1 crédito'], ['plano','Usar meu plano'], ['saldo','Usar saldo']]) {
          const button = doc.createElement('button');
          button.type = 'button';
          button.className = 'teste-pay';
          button.textContent = title;
          button.hidden = true;
          button.addEventListener('click', async () => {
            if (auth() !== order.paymentCredential || !order.paymentPending || card.busy) return;
            card.busy = pay.disabled = true;
            feedback.textContent = 'Conferindo pagamento…';
            try {
              await app.liberarPreviaComSaldo(order.id, method);
              feedback.textContent = 'Imagem liberada.';
            } catch (error) {
              feedback.textContent = error.message;
            } finally {
              card.busy = pay.disabled = false;
              void refresh();
            }
          });
          item.insertBefore(button,pay);
          card.methods.push({ method, button });
        }
      }
      pay.addEventListener('click', async () => {
        const credential = auth();
        if (card.busy || !credential || order.paymentCredential !== credential || !order.paymentPending) return;
        card.busy = true;
        pay.disabled = true;
        if (card.offer) app.OmascoteVideoPreview.record(order.id, 'pix_cartao');
        feedback.textContent = 'Abrindo Pix…';
        try {
          const pix = await app.gerarPixPedido(order.id);
          if (auth() !== credential || !order.paymentPending) return;
          if (!pix?.pix_copia_cola) throw new Error('Pix indisponível');
          app.abrirModalPixQr(order.id, { ...pix, previa_imagem:protectedArt });
          feedback.textContent = '';
        } catch {
          if (card.offer) app.OmascoteVideoPreview.record(order.id, 'pix_erro');
          feedback.textContent = 'Não foi possível abrir o Pix agora. Tente novamente.';
          void refresh();
        } finally {
          card.busy = pay.disabled = false;
        }
      });
      return card;
    }

    function createProgressCard(order, doc) {
      const item = doc.createElement('article');
      item.className = 'teste-delivery teste-progress';
      item.setAttribute('role', 'progressbar');
      item.setAttribute('aria-label', order.mode === 'image_video' ? 'Progresso estimado do vídeo' : 'Progresso estimado da imagem');
      const percent = doc.createElement('span');
      percent.setAttribute('aria-hidden', 'true');
      item.append(percent);
      return { item, percent, kind: 'progress' };
    }

    function createFailureCard(doc) {
      const item = doc.createElement('p');
      item.className = 'teste-delivery teste-delivery-feedback';
      item.setAttribute('role', 'status');
      item.textContent = 'O pedido precisa de atenção. Abra Meus pedidos.';
      return { item, kind: 'failed' };
    }

    function createSignInCard(doc) {
      const item = doc.createElement('article');
      item.className = 'teste-delivery teste-payment';
      const button = doc.createElement('button');
      button.type = 'button';
      button.className = 'teste-pay';
      button.textContent = 'Entrar para ver sua imagem';
      button.addEventListener('click', () => app.abrirCadastroVisitanteModal({ entradaChat:true }));
      item.append(button);
      return { item, kind: 'sign-in' };
    }

    function updateProgress() {
      let visible = false;
      for (const [id, card] of view.cards) {
        if (card.kind !== 'progress') continue;
        visible = true;
        const order = orders.get(id);
        const duration = estimates[order.mode] || estimates.image;
        const value = Math.min(99, Math.max(0, Math.floor((Date.now() - order.startedAt) * 100 / duration)));
        if (card.item.getAttribute('aria-valuenow') === String(value)) continue;
        card.item.setAttribute('aria-valuenow', String(value));
        card.percent.textContent = value + '%';
      }
      if (visible && !progressTimer) progressTimer = setInterval(updateProgress, 500);
      if (!visible && progressTimer) {
        clearInterval(progressTimer);
        progressTimer = undefined;
      }
    }

    function render() {
      if (!view) return;
      const { doc, cards } = view;
      const { exact, legacy } = anchors(doc);
      let added = false;
      const scroll = doc.querySelector('.lab-scroll');
      const follow = scroll && scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight < 72;
      for (const order of orders.values()) {
        let card = cards.get(order.id);
        const anchor = exact.get(order.id) || legacy.find(({ start, end }) =>
          order.orderedAt >= start && order.orderedAt < end)?.message;
        const current = token && order.paymentCredential === token && !order.missing;
        const requiresSignIn = order.requiresAccount && app.ia4ContaAutoPendente?.();
        const kind = !current ? null : order.previewFirst && order.paymentPending && !order.failed ?
          (order.preview ? 'preview' : 'progress') : order.paymentPending && !order.failed ? 'pix' :
          order.imageReady && (order.ready || order.failed) ? (requiresSignIn ? 'sign-in' : 'art') : order.failed ? 'failed' :
          Number.isFinite(order.startedAt) ? 'progress' : null;
        let previousItem;
        if (card && (!anchor || card.kind !== kind)) {
          previousItem = card.item;
          if (!anchor || !kind) previousItem.remove();
          cards.delete(order.id);
          card = undefined;
        }
        if (!anchor || !kind) {
          removeCompanion(order.id);
          continue;
        }
        if (!card) {
          card = (kind === 'pix' || kind === 'preview') ? createPaymentCard(order, doc, kind === 'preview') : kind === 'progress' ? createProgressCard(order, doc) :
            kind === 'failed' ? createFailureCard(doc) : kind === 'sign-in' ? createSignInCard(doc) : createCard(order);
          previousItem?.replaceWith(card.item);
          cards.set(order.id, card);
          if (!previousItem && scroll?.contains(anchor) && !anchor.nextElementSibling) added = true;
        }
        const showCompanion = order.id === firstImageId && order.product && order.mode === 'image' &&
          scroll?.contains(anchor) && (kind === 'progress' || (kind === 'art' && view.companions.has(order.id)));
        const hasCompanion = view.companions.has(order.id);
        attach(card, anchor, order, showCompanion);
        if (showCompanion && !hasCompanion && !anchor.nextElementSibling) added = true;
        if ((kind === 'art' || kind === 'preview') && scroll?.contains(anchor)) {
          if (kind === 'preview' && order.clip) app.OmascoteVideoPreview?.record(order.id, 'cartao');
          window.OmascoteCampaign?.track('arte_exibida', { formato:order.mode }, {once:'arte_exibida:' + order.id});
        }
        if (kind === 'pix' || kind === 'preview') {
          if (kind === 'preview') {
            if (card.url !== order.preview) {
              if (!card.url && follow && scroll.contains(anchor) && !anchor.nextElementSibling) {
                card.image.addEventListener('load', () => {
                  if (card.item.isConnected) scroll.scrollTop = scroll.scrollHeight;
                }, { once: true });
              }
              card.image.src = card.url = order.preview;
            }
            for (const {method,button} of card.methods) button.hidden = !order.methods?.[method];
          }
          const label = order.paymentAmount > 0 ? (kind === 'preview' ? 'Liberar com Pix - ' : 'Pagar Pix · ') + money.format(order.paymentAmount) : 'Pagar Pix';
          if (card.pay.textContent !== label) card.pay.textContent = label;
          continue;
        }
        if (kind !== 'art') continue;
        if (order.clip) {
          card.imageButton.remove();
          card.videoButton.hidden = !order.videoReady;
          if (card.videoButton.textContent !== '↓ Baixar vídeo · MP4') card.videoButton.textContent = '↓ Baixar vídeo · MP4';
          card.item.classList.add('teste-video-only');
          continue;
        }
        if (card.url !== order.preview) {
          card.url = order.preview;
          if (card.url) card.image.src = card.url;
          else {
            card.image.removeAttribute('src');
            card.image.hidden = true;
            card.fallback.hidden = false;
          }
        }
        card.videoButton.hidden = !order.videoReady;
        if (order.mode === 'image_video' && order.failed && !order.videoReady && !card.videoFailed) {
          card.videoFailed = true;
          card.feedback.textContent = 'O vídeo precisa de atenção. Abra Meus pedidos.';
        }
      }
      for (const list of doc.querySelectorAll('.teste-deliveries:empty')) list.remove();
      updateProgress();
      if (added && follow) doc.defaultView?.requestAnimationFrame(() => { scroll.scrollTop = scroll.scrollHeight; });
    }

    function acceptStatus(order, current) {
      const status = String(current.status || '').trim().toLowerCase();
      const wasPending = order.paymentCredential === token && order.paymentPending;
      order.orderedAt = Date.parse(current.criado_em);
      order.paymentPending = current.pagamento_pendente === true || status === 'aguardando_pagamento';
      order.paymentCredential = token;
      order.paymentAmount = Number(current.valor_pendente) || 0;
      order.clip = current.somente_video === true;
      order.narrated = current.narracao_ia === true;
      order.previewFirst = current.regra_pagamento_versao === 'image_preview_v1';
      order.methods = {credito:current.pode_usar_credito, plano:current.pode_usar_plano, saldo:current.pode_usar_saldo};
      order.imageReady = !order.paymentPending && (current.imagem_pronta === true || status === 'pronto');
      order.requiresAccount = current.cadastro_pendente === true;
      order.preview = order.imageReady || (order.previewFirst && current.imagem_pronta) ? previewUrl(current.imagem_url) : '';
      order.approved = current.aprovado_cliente === true;
      order.videoReady = order.imageReady && current.video_pronto === true;
      const includesVideo = order.mode === 'image_video' || app.pedidoIncluiVideoPago?.(current);
      order.mode = includesVideo ? 'image_video' : 'image';
      order.ready = order.imageReady && (!includesVideo || order.videoReady);
      order.failed = /erro|fail|falh|cancelad|blocked|rejected/.test(status) ||
        (includesVideo && app.estadoEntregaVideoPedido?.(current) === 'falhou');
      order.missing = false;
      if (order.paymentPending && !order.previewFirst) delete order.startedAt;
      else if (!order.ready && !order.failed && !Number.isFinite(order.startedAt)) {
        order.startedAt = (wasPending ? Date.now() : order.orderedAt) || Date.now();
      }
      if (wasPending && current.pagamento_pendente === false && !order.paymentPending && !order.failed) {
        const modal = app.document.getElementById('pixQrModal');
        if (modal?.dataset.pixOrderId === order.id && modal.classList.contains('open')) app.fecharModalPixQr(true);
      }
    }

    async function refresh() {
      clearTimeout(poll);
      const credential = auth();
      if (token !== credential) {
        token = credential;
        firstImageId = undefined;
        for (const order of orders.values()) {
          Object.assign(order, { imageReady: false, videoReady: false, ready: false, approved: false, failed: false, missing: false, preview: '' });
          if (order.paymentCredential !== credential && order.paymentCredential) delete order.startedAt;
        }
        render();
      }
      if (request || !credential || !app?.OMASCOTE_API_BASE_RESOLVED || !orders.size) return;
      request = true;
      try {
        const response = await fetch(new URL('/meus-pedidos', app.OMASCOTE_API_BASE_RESOLVED), {
          headers: { Authorization: 'Bearer ' + credential },
          cache: 'no-store',
          signal: AbortSignal.timeout?.(8000)
        });
        const data = response.ok ? await response.json() : null;
        if (auth() !== credential || token !== credential) return;
        if (Array.isArray(data?.pedidos)) {
          const latest = new Map(data.pedidos.map(order => [String(order.id), order]));
          // The API returns the full account history, most recent first.
          const firstImage = data.pedidos.findLast(item => (!item.pagamento_pendente || item.regra_pagamento_versao === 'image_preview_v1') &&
            item.status !== 'aguardando_pagamento' && orders.get(String(item.id))?.mode !== 'image_video' &&
            !app.pedidoIncluiVideoPago?.(item));
          firstImageId = firstImage ? String(firstImage.id) : undefined;
          for (const order of orders.values()) {
            const current = latest.get(order.id);
            if (current) acceptStatus(order, current);
            else if (Date.now() - order.createdAt > 60000 && !order.imageReady) order.missing = true;
          }
          render();
          remember();
        }
      } catch {
        // Retain the current state on a temporary connection failure.
      } finally {
        request = false;
        if (auth() !== credential) void refresh();
        else if ([...orders.values()].some(order => !order.ready && !order.failed && !order.missing)) {
          const pendingClip = [...orders.values()].some(o => o.clip && !o.ready && !o.failed && !o.missing);
          poll = setTimeout(() => void refresh(), pendingClip ? 4500 : pollMs);
        }
      }
    }

    function remember() {
      const saved = [...orders.values()].slice(-20).map(({ id, mode, product, variant, createdAt, startedAt, requiresAccount }) =>
        ({ id, mode, product, variant, createdAt, startedAt, requiresAccount }));
      try { sessionStorage.setItem(storageKey, JSON.stringify(saved)); }
      catch { /* Delivery still works when storage is unavailable. */ }
    }

    function track(resultOrders, mode, product, variant) {
      const credential = auth();
      for (const order of resultOrders.filter(order => validId.test(order?.id || ''))) {
        const id = String(order.id);
        const existing = orders.get(id);
        const record = existing || { id, mode, createdAt: Date.now() };
        record.mode ??= mode;
        record.product ??= product;
        record.variant ??= variant;
        if (order.requiresAccount === true) record.requiresAccount = true;
        if (!record.paymentCredential) Object.assign(record, {
          paymentPending: order.paymentPending === true,
          previewFirst: order.previewFirst === true,
          paymentAmount: Number(order.paymentAmount) || 0,
          paymentCredential: credential
        });
        if ((!record.paymentPending || record.previewFirst) && !Number.isFinite(record.startedAt)) record.startedAt = Date.now();
        orders.set(id, record);
      }
      remember();
      void refresh();
      render();
    }

    async function recoverEarlierChatOrders() {
      const credential = auth();
      if (!credential || recoveredFor === credential || orders.size || !app?.consultarPedidoPorClientRequestId) return;
      recoveredFor = credential;
      let requests;
      try {
        requests = Object.keys(sessionStorage).filter(key => key.startsWith('omascote_chat_request_'))
          .map(key => sessionStorage.getItem(key)).filter(id => /^chat_pedido_[a-z0-9_-]{8,100}$/i.test(id)).slice(-6);
      } catch { return; }
      // Earlier releases only saved the chat's request key. Resolve it through the same authenticated lookup as the storefront.
      const recovered = await Promise.allSettled(requests.map(id => app.consultarPedidoPorClientRequestId(id)));
      if (auth() !== credential) return;
      for (const item of recovered) {
        const order = item.status === 'fulfilled' && item.value.ok ? item.value.pedido : null;
        const id = String(order?.pedido_id || '');
        if (!validId.test(id) || orders.has(id)) continue;
        orders.set(id, { id, mode: app.modoProgressoPedido?.(order), createdAt: Date.now() });
      }
      if (orders.size) {
        remember();
        void refresh();
      }
    }

    window.addEventListener('storage', event => {
      if (!event.key || event.key === 'omascote_token') {
        void refresh();
        void recoverEarlierChatOrders();
      }
    });
    return { mount, track, connect: nativeApp => {
      app = nativeApp;
      void refresh();
      void recoverEarlierChatOrders();
    } };
  };
})();
