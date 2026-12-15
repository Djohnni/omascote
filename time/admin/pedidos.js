(() => {
  'use strict';
  const api = ['localhost', '127.0.0.1'].includes(location.hostname)
    ? 'http://127.0.0.1:3199' : 'https://api.omascote.com.br';
  const byId = id => document.getElementById(id);
  const access = byId('access'), panel = byId('panel'), refresh = byId('refresh');
  const list = byId('list'), query = byId('query'), filter = byId('filter');
  const confirmDelete = byId('confirmDelete'), saved = byId('saved'), remove = byId('remove');
  const formatDate = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short'
  });
  const date = value => Number.isFinite(Date.parse(value)) ? formatDate.format(new Date(value)) : '';
  const fold = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const token = () => {
    try { return localStorage.getItem('omascote_token') || ''; }
    catch { return ''; }
  };
  let session, orders = [], operation, selected;

  function notice(message = '', error = false) {
    byId('notice').textContent = message;
    byId('notice').classList.toggle('error', error);
  }

  function reset() {
    session?.controller.abort();
    session = operation = selected = null;
    if (confirmDelete.open) confirmDelete.close();
    byId('deleteCode').textContent = '';
    orders = [];
    query.value = '';
    filter.value = 'all';
    list.replaceChildren();
    byId('count').textContent = '';
    byId('empty').hidden = panel.hidden = refresh.hidden = access.hidden = true;
    refresh.disabled = false;
    notice();
  }

  function showAccess(status, message) {
    reset();
    const auth = status === 401 || status === 403;
    byId('accessTitle').textContent = auth ? 'Acesso do administrador' : 'Não foi possível abrir os pedidos';
    byId('accessText').textContent = auth
      ? 'Entre no O Mascote com a conta de administrador em outra aba. Volte aqui e toque em “Verificar acesso”.'
      : message;
    byId('login').hidden = !auth;
    byId('retry').textContent = auth ? 'Verificar acesso' : 'Tentar novamente';
    access.hidden = false;
  }

  function active(s) {
    if (session !== s || s.controller.signal.aborted) return false;
    if (token() === s.token) return true;
    showAccess(401);
    return false;
  }

  async function request(s, path, method = 'GET') {
    if (!active(s)) return null;
    const control = new AbortController();
    const cancel = () => control.abort();
    s.controller.signal.addEventListener('abort', cancel, { once: true });
    const timeout = setTimeout(cancel, 40000);
    try {
      const res = await fetch(api + '/time/admin' + path, {
        method, signal: control.signal, cache: 'no-store', credentials: 'omit',
        redirect: 'error', headers: { Authorization: 'Bearer ' + s.token }
      });
      if (!active(s)) return null;
      if (res.status === 401 || res.status === 403) {
        showAccess(res.status);
        return null;
      }
      const body = await res.json().catch(() => null);
      if (!active(s)) return null;
      if (!res.ok || !body?.ok) throw new Error(body?.error || 'Não foi possível concluir. Tente novamente.');
      return body;
    } catch (error) {
      if (error.name === 'AbortError' || error instanceof TypeError) {
        throw new Error('Falha na conexão. Verifique a internet e tente novamente.');
      }
      throw error;
    } finally {
      clearTimeout(timeout);
      s.controller.signal.removeEventListener('abort', cancel);
    }
  }

  function render() {
    const search = fold(query.value);
    const matches = orders.filter(order => {
      if (filter.value === 'pending' && order.downloadedAt) return false;
      if (filter.value === 'done' && !order.downloadedAt) return false;
      return fold([order.code, order.cliente, ...order.firstNames].join(' ')).includes(search);
    });
    byId('count').textContent = matches.length === 1 ? '1 pedido' : matches.length + ' pedidos';
    byId('empty').textContent = orders.length ? 'Nenhum pedido encontrado.' : 'Nenhuma homenagem recebida até agora.';
    byId('empty').hidden = matches.length > 0;
    const fragment = document.createDocumentFragment();
    for (const order of matches) {
      const row = byId('order').content.firstElementChild.cloneNode(true);
      const cell = key => row.querySelector('.' + key);
      cell('code').textContent = order.code;
      cell('client').textContent = order.cliente || '';
      cell('client').hidden = !order.cliente;
      cell('created').textContent = date(order.createdAt);
      cell('created').dateTime = order.createdAt;
      cell('total').textContent = order.players + (order.players === 1 ? ' jogador' : ' jogadores') +
        ' · ' + order.photos + (order.photos === 1 ? ' foto' : ' fotos') +
        (order.sponsors ? ' · ' + order.sponsors + (order.sponsors === 1 ? ' patrocinador' : ' patrocinadores') : '');
      cell('names').textContent = order.firstNames.join(', ') +
        (order.firstNames.length && order.players > order.firstNames.length ? '…' : '');
      cell('state').textContent = order.downloadedAt ? 'Baixado em ' + date(order.downloadedAt) : 'Pendente';
      cell('state').classList.toggle('pending', !order.downloadedAt);
      const download = cell('download'), trash = cell('trash');
      download.disabled = trash.disabled = Boolean(operation);
      download.addEventListener('click', () => start(order, 'download'));
      if (operation?.id === order.id) {
        download.querySelector('span').textContent = operation.type === 'download' ? 'Preparando…' : 'Excluindo…';
      }
      if (order.downloadedAt) {
        trash.hidden = false;
        trash.setAttribute('aria-label', 'Excluir pedido ' + order.code);
        trash.title = 'Excluir pedido';
        trash.addEventListener('click', () => {
          selected = order;
          byId('deleteCode').textContent = order.code;
          saved.checked = false;
          remove.disabled = true;
          confirmDelete.showModal();
        });
      }
      fragment.append(row);
    }
    list.replaceChildren(fragment);
  }

  async function load() {
    const s = session;
    if (!s || !active(s) || s.loading || operation || confirmDelete.open) return;
    s.loading = refresh.disabled = true;
    try {
      const body = await request(s, '/pedidos');
      if (!body || !active(s)) return;
      orders = body.pedidos.slice().sort((a,b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
      access.hidden = true;
      panel.hidden = refresh.hidden = false;
      render();
      notice();
    } catch (error) {
      if (!active(s)) return;
      if (panel.hidden) showAccess(0, error.message);
      else notice(error.message, true);
    } finally {
      if (active(s)) s.loading = refresh.disabled = false;
    }
  }

  // O servidor só marca o pedido como baixado depois de transmitir o arquivo inteiro.
  async function checkDownload(s, order) {
    for (const seconds of [5, 10, 15, 30, 60, 120, 240]) {
      await new Promise(resolve => setTimeout(resolve, seconds * 1000));
      if (!active(s)) return;
      if (orders.find(item => item.id === order.id)?.downloadedAt !== order.downloadedAt) return;
      if (!document.hidden) await load();
    }
  }

  async function download(s, order, path) {
    const until = Date.now() + 10 * 60 * 1000;
    notice('Preparando o ZIP de ' + order.code + '…');
    do {
      const body = await request(s, path + '/download', 'POST');
      if (!body || !active(s)) return;
      if (body.status === 'ready' && typeof body.url === 'string') {
        const url = new URL(body.url, api);
        if (url.origin !== api || !url.pathname.startsWith('/time/baixar/') || url.username || url.password) {
          throw new Error('Link de download inválido. Tente novamente.');
        }
        // O servidor entrega o anexo sem expor a sessão nem carregar o ZIP na memória da página.
        const link = document.createElement('a');
        link.href = url.href;
        link.referrerPolicy = 'no-referrer';
        document.body.append(link);
        link.click();
        link.remove();
        notice('Download solicitado. Confira o arquivo de ' + order.code + ' nos downloads do navegador.');
        checkDownload(s, order);
        return;
      }
      if (body.status !== 'preparing') throw new Error('Não foi possível preparar o ZIP.');
      await new Promise(resolve => setTimeout(resolve, 2000));
    } while (active(s) && Date.now() < until);
    throw new Error('O ZIP ainda está sendo preparado. Tente baixar novamente em instantes.');
  }

  async function start(order, type) {
    const s = session;
    if (!s || !active(s) || operation || !orders.includes(order)) return;
    if (s.loading) return notice('Aguarde a atualização e tente novamente.');
    operation = { id: order.id, type };
    refresh.disabled = true;
    render();
    const path = '/' + encodeURIComponent(order.id);
    try {
      if (type === 'download') await download(s, order, path);
      else if (order.downloadedAt && await request(s, path, 'DELETE') && active(s)) {
        orders = orders.filter(item => item.id !== order.id);
        notice('Pedido ' + order.code + ' excluído.');
      }
    } catch (error) {
      if (active(s)) notice(error.message, true);
    } finally {
      if (active(s)) {
        operation = null;
        refresh.disabled = false;
        render();
      }
    }
  }

  function init() {
    reset();
    const auth = token();
    if (!auth) return showAccess(401);
    session = { token: auth, controller: new AbortController() };
    notice('Carregando pedidos…');
    load();
  }
  saved.addEventListener('change', () => { remove.disabled = !saved.checked; });
  remove.addEventListener('click', () => {
    if (!selected?.downloadedAt || !saved.checked) return;
    confirmDelete.close();
    start(selected, 'delete');
  });
  byId('cancel').addEventListener('click', () => confirmDelete.close());
  confirmDelete.addEventListener('close', () => { selected = null; byId('deleteCode').textContent = ''; });
  query.addEventListener('input', render);
  filter.addEventListener('change', render);
  refresh.addEventListener('click', load);
  byId('retry').addEventListener('click', init);
  window.addEventListener('storage', event => { if (!event.key || event.key === 'omascote_token') init(); });
  window.addEventListener('pagehide', reset);
  window.addEventListener('pageshow', event => { if (event.persisted) init(); });
  init();
})();
