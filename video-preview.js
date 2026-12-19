/* Only protected clips use this player. Keep the signed preview URL inside the media element. */
(() => {
  'use strict';
  const offers = new Map();
  const money = new Intl.NumberFormat('pt-BR', {style:'currency', currency:'BRL'});
  const valid = id => /^[a-zA-Z0-9_-]{1,120}$/.test(id);
  const storage = {
    read(key) { try { return sessionStorage.getItem('clip:' + key); } catch { return null; } },
    save(key) { try { sessionStorage.setItem('clip:' + key, '1'); } catch {} }
  };
  function record(id, action) {
    if (!valid(id)) return;
    window.OmascoteCampaign?.track('video_previa', {alvo:action}, {
      once:'video:' + id + ':' + action, orderRef:id, stage:false,
      immediate:action.startsWith('motivo_') || action === 'pix_erro'
    });
  }

  function register(id, amount, anchor, pending) {
    if (!valid(id) || !(Number(amount) > 0)) return;
    const auth = localStorage.getItem('omascote_token');
    const active = () => anchor.isConnected && auth && auth === localStorage.getItem('omascote_token') && pending();
    const offer = {id, amount, anchor, active};
    for (const [key, old] of offers) if (!old.active()) offers.delete(key);
    offers.set(id, offer);
    return offer;
  }

  function ask(id) {
    const offer = offers.get(id);
    if (!offer?.active() || storage.read('survey:' + id)) return;
    const host = offer.anchor;
    if (host.querySelector('.clipSurvey')) return;
    const doc = host.ownerDocument;
    const survey = doc.createElement('div');
    survey.className = 'clipSurvey';
    survey.setAttribute('role', 'group');
    survey.setAttribute('aria-label','Pesquisa opcional');
    const heading = doc.createElement('span');
    heading.textContent = 'O que faltou para liberar o vídeo?';
    survey.append(heading);
    const options = [
      ['preco','Achei caro'], ['resultado','Não gostei do resultado'], ['teste','Só estava testando'],
      ['pix','Tive dificuldade com o Pix'], ['depois','Vou comprar depois'], ['','Pular']
    ];
    for (const [code, label] of options) {
      const button = doc.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.addEventListener('click', () => {
        if (code && offer.active()) record(id, 'motivo_' + code);
        storage.save('survey:' + id);
        if (!code) return survey.remove();
        survey.setAttribute('role','status');
        survey.textContent = 'Obrigado pela resposta!';
        setTimeout(() => survey.remove(), 3000);
      });
      survey.append(button);
    }
    host.append(survey);
    record(id,'pergunta');
    // Keep the payment button and the optional question together, without stealing focus.
    requestAnimationFrame(() => {
      if (survey.isConnected && !doc.querySelector('dialog[open]')) survey.scrollIntoView({block:'nearest'});
    });
  }

  function watch(video, id) {
    let started = false, auto = false, last = 0, seconds = 0;
    function sample() {
      const at = video.currentTime;
      const delta = at - last;
      if (!document.hidden && !video.seeking && delta > 0 && delta < 1.25) seconds += delta;
      last = at;
    }
    video.addEventListener('playing', () => {
      if (!started) {
        if (storage.read('play:' + id)) record(id, 'repetiu');
        storage.save('play:' + id);
        record(id,'play');
        started = true;
      } else if (auto) {
        record(id,'loop');
        auto = false;
      }
      last = video.currentTime;
    });
    video.addEventListener('timeupdate', sample);
    video.addEventListener('seeking', () => {
      if (started && !auto && last > 1 && video.currentTime < .5) record(id,'repetiu');
      last = video.currentTime;
    });
    video.addEventListener('ended', () => {
      sample();
      if (started && seconds >= video.duration * .9 && !document.hidden) record(id,'fim');
      seconds = 0;
      last = 0;
      auto = true;
      if (video.isConnected && !document.hidden) video.play().catch(() => {});
    });
    video.addEventListener('error', () => {
      if (video.hasAttribute('src')) record(id,'erro_video');
    });
  }

  function attach(dialog, video, offer) {
    const {id, amount, active} = offer;
    dialog.classList.add('clipPlayer');
    const pay = document.createElement('button');
    pay.type = 'button';
    const label = 'Liberar sem marca por ' + money.format(amount);
    pay.textContent = label;
    pay.className = 'clipUnlock';
    const message = document.createElement('div');
    message.setAttribute('role','status');
    dialog.append(pay, message);
    record(id,'abriu');
    watch(video, id);
    pay.onclick = async () => {
      if (pay.disabled || !active()) return;
      pay.disabled = true;
      pay.textContent = 'Abrindo Pix…';
      message.textContent = '';
      record(id,'pix_video');
      try {
        const pix = await window.gerarPixPedido(id);
        if (!dialog.open || !active()) return;
        if (!pix?.pix_copia_cola) throw new Error();
        window.abrirModalPixQr(id, {...pix, previa_imagem:true});
        if (!document.getElementById('pixQrModal')?.classList.contains('open')) throw new Error();
        dialog.close('pix');
        document.getElementById('pixQrCloseBtn')?.focus({preventScroll:true});
      } catch {
        record(id,'pix_erro');
        message.textContent = 'Não foi possível abrir o Pix. Tente de novo.';
      } finally {
        pay.disabled = false;
        pay.textContent = label;
      }
    };
    dialog.addEventListener('close', () => {
      if (dialog.returnValue !== 'pix') ask(id);
    }, {once:true});
  }
  function historyClip(button) {
    const id = button.dataset.clipId;
    const offer = register(id, button.dataset.amount, button.parentElement, () => button.isConnected);
    window.abrirPreviaProtegida(button.firstElementChild.src, true, offer);
  }
  window.OmascoteVideoPreview = Object.freeze({register, attach, record, ask, historyClip});
})();
