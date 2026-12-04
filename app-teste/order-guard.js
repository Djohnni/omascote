(() => {
  'use strict';
  const frame = document.getElementById('integratedChatFrame');
  if (!frame || !document.body.classList.contains('teste-engine')) return;

  // The original chat also accepts typed confirmation of a saved draft.
  const singlePlayer = new Set(['jogador_escudo', 'contratacao']);
  window.addEventListener('message', event => {
    if (event.source !== frame.contentWindow || event.origin !== location.origin) return;
    const { type, draft, files, requestId } = event.data || {};
    if (type !== 'omascote-chat:create-order' || !singlePlayer.has(draft?.flow)) return;
    const names = String(draft.values?.players || '').split(/\r?\n/).filter(line => line.trim());
    const photos = Array.isArray(files) ? files.filter(file => file.field === 'player_photos') : [];
    if (names.length <= 1 && photos.length <= 1) return;
    event.stopImmediatePropagation();
    frame.contentWindow.postMessage({
      type: 'omascote-chat:order-result', requestId,
      result: { ok: false, error: 'Escolha um jogador e uma foto por pedido.' }
    }, location.origin);
  }, true);
})();
