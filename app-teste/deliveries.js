(() => {
  'use strict';
  const storageKey = 'omascote_test_chat_orders_v1';
  const validId = /^[a-zA-Z0-9_-]{1,120}$/;
  const pollMs = 10000;

  function restoreOrders() {
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey) || '[]');
      return saved.filter(order => validId.test(order?.id || '') && Number.isFinite(order.createdAt)).slice(-20);
    } catch {
      return [];
    }
  }

  window.createTestDeliveries = onStatus => {
    const orders = new Map(restoreOrders().map(order => [order.id, order]));
    const auth = () => localStorage.getItem('omascote_token') || '';
    let app, view, token, request, poll, recoveredFor;

    function mount(doc) {
      if (view?.doc === doc) return;
      view?.observer.disconnect();
      const list = doc.createElement('section');
      list.className = 'teste-deliveries';
      list.setAttribute('aria-label', 'Artes da conversa');
      list.hidden = true;
      const observer = new MutationObserver(place);
      view = { doc, list, observer, cards: new Map() };
      observer.observe(doc.getElementById('root'), { childList: true, subtree: true });
      render();
    }

    function place() {
      const { doc, list } = view;
      const scroll = doc.querySelector('.lab-scroll');
      if (!scroll || list.hidden) return;
      const draft = scroll.querySelector(':scope > .lab-form');
      if (list.parentNode !== scroll || list.nextElementSibling !== draft) scroll.insertBefore(list, draft);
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
      if (card.busy || !order.imageReady || (video && !order.videoReady)) return;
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
      const card = { item, image, fallback, imageButton, videoButton, feedback };
      imageButton.addEventListener('click', () => void download(order, false, card));
      videoButton.addEventListener('click', () => void download(order, true, card));
      return card;
    }

    function render() {
      if (!view) return;
      const { list, doc, cards } = view;
      let added = false;
      const scroll = doc.querySelector('.lab-scroll');
      const follow = scroll && (scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight < 72 ||
        !scroll.querySelector('.lab-form'));
      for (const order of orders.values()) {
        let card = cards.get(order.id);
        if (!order.imageReady) {
          if (card) { card.item.remove(); cards.delete(order.id); }
          continue;
        }
        if (!card) {
          card = createCard(order);
          cards.set(order.id, card);
          list.append(card.item);
          added = true;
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
      }
      list.hidden = cards.size === 0;
      place();
      if (added && follow) doc.defaultView?.requestAnimationFrame(() => { scroll.scrollTop = scroll.scrollHeight; });
    }

    function acceptStatus(order, current) {
      const status = String(current.status || '').trim().toLowerCase();
      order.paymentPending = current.pagamento_pendente === true || status === 'aguardando_pagamento';
      order.imageReady = !order.paymentPending && (current.imagem_pronta === true || status === 'pronto');
      order.preview = order.imageReady ? previewUrl(current.imagem_url) : '';
      order.approved = current.aprovado_cliente === true;
      order.videoReady = order.imageReady && current.video_pronto === true;
      const includesVideo = order.mode === 'image_video' || app.pedidoIncluiVideoPago?.(current);
      order.ready = order.imageReady && (!includesVideo || order.videoReady);
      order.failed = /erro|fail|falh|cancelad|blocked|rejected/.test(status) ||
        (includesVideo && app.estadoEntregaVideoPedido?.(current) === 'falhou');
      order.missing = false;
    }

    async function refresh() {
      clearTimeout(poll);
      const credential = auth();
      if (token !== credential) {
        token = credential;
        for (const order of orders.values()) {
          Object.assign(order, { imageReady: false, videoReady: false, ready: false, approved: false, failed: false, missing: false, preview: '' });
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
          for (const order of orders.values()) {
            const current = latest.get(order.id);
            if (current) acceptStatus(order, current);
            else if (Date.now() - order.createdAt > 60000 && !order.imageReady) order.missing = true;
          }
          render();
          onStatus();
        }
      } catch {
        // Retain the current state on a temporary connection failure.
      } finally {
        request = false;
        if (auth() !== credential) void refresh();
        else if ([...orders.values()].some(order => !order.ready && !order.failed && !order.missing)) {
          poll = setTimeout(() => void refresh(), pollMs);
        }
      }
    }

    function remember() {
      const saved = [...orders.values()].slice(-20).map(({ id, mode, createdAt }) => ({ id, mode, createdAt }));
      try { sessionStorage.setItem(storageKey, JSON.stringify(saved)); }
      catch { /* Delivery still works when storage is unavailable. */ }
    }

    function track(resultOrders, mode) {
      const tracked = resultOrders.filter(order => validId.test(order?.id || '')).map(order => {
        const id = String(order.id);
        const existing = orders.get(id);
        if (existing) return existing;
        const record = { id, mode, paymentPending: order.paymentPending === true, createdAt: Date.now() };
        orders.set(id, record);
        return record;
      });
      remember();
      void refresh();
      return tracked;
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
