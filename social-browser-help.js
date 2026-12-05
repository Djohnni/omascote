/* Google-first account presentation; existing authentication handlers remain in control. */
(() => {
  'use strict';
  if (typeof ia4DetectarAmbienteNavegacao !== 'function') return;
  const environment = ia4DetectarAmbienteNavegacao();
  const modal = document.getElementById('authVisitanteModal');
  const googleBox = document.getElementById('googleLoginBox');
  if (!modal || !googleBox) return;
  const headline = 'Entre com o Google para ganhar as 2 artes grátis.';
  const explanation = 'As artes grátis são liberadas somente ao entrar com o Google pelo navegador. Clique em “Entre com o Google” para continuar.';
  const signature = 'Atenciosamente, equipe IA4Tube.';
  const make = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  const note = () => { const p = make('p', '', 'socialSignupNote'); p.append(make('em', explanation)); return p; };
  const footer = () => make('p', signature, 'socialSignupSignature');
  const direct = ia4DestinoAppSeguro(); direct.searchParams.set('cadastro', 'google');
  direct.searchParams.delete('primeira_arte');
  const intro = googleBox.querySelector('p');
  if (intro) { intro.textContent = headline; intro.classList.add('socialSignupTitle'); intro.tabIndex = -1; }
  googleBox.querySelector('#googleLoginModal')?.after(footer());

  // Keep the real inputs and their existing listeners, IDs and submit handlers.
  const details = make('details', '', 'socialPasswordOptions'); details.id = 'passwordLoginOptions';
  const summary = make('summary', 'Entrar ou cadastrar com senha');
  const manual = make('div', '', 'socialPasswordFields');
  const first = document.getElementById('labelNomeTime');
  const message = document.getElementById('authVisitanteMsg');
  if (first && message) {
    first.before(details); details.append(summary, manual);
    let node = first;
    while (node && node !== message) { const next = node.nextSibling; manual.append(node); node = next; }
  }
  let primary = true;
  let chatEntry = false;
  let googleReady = typeof googleLoginInicializado !== 'undefined' && googleLoginInicializado;
  let manualInUse = false;
  let updateWebviewHelp;
  function updateChatAccess() {
    const showGoogle = chatEntry && googleReady && !manualInUse;
    details.hidden = showGoogle;
    modal.classList.toggle('socialChatManual', chatEntry && !showGoogle);
  }
  function setGoogleAvailable(available) {
    googleReady = available;
    updateChatAccess();
  }
  details.addEventListener('focusin', () => {
    if (chatEntry) {
      manualInUse = true;
      updateChatAccess();
    }
  });
  function prepare(options = {}) {
    chatEntry = options.chatEntry === true;
    manualInUse = false;
    primary = chatEntry || options.primary !== false;
    modal.classList.toggle('socialGoogleFirst', primary);
    modal.classList.toggle('socialChatEntry', chatEntry);
    details.open = chatEntry || !primary;
    const title = chatEntry ? (options.checkout ? 'Entre para enviar seu pedido' : 'Entrar') : 'Finalizar arte';
    modal.querySelector('.modalTitle').textContent = title;
    updateChatAccess();
    if (!chatEntry) updateWebviewHelp?.(options.firstArt === true);
    modal.querySelector('.modalCard')?.setAttribute('aria-label', chatEntry ? title :
      primary ? 'Cadastro com Google' : 'Entrar ou criar conta');
  }
  function focus() {
    if (chatEntry) {
      if (!modal.contains(document.activeElement)) modal.querySelector('.modalCard')?.focus({ preventScroll:true });
      return;
    }
    const target = details.open ? document.getElementById('authWhatsapp')
      : modal.querySelector('#googleLoginWebviewHelp .socialSignupTitle') || intro || modal.querySelector('.modalClose');
    target?.focus({ preventScroll:true });
  }
  window.OmascoteSignupUI = Object.freeze({ prepare, focus, setGoogleAvailable });
  prepare();

  if (environment.navegadorInterno && !ia4RotaPublicaAtual()) {
    const home = document.getElementById('vitrineHome'), hero = home?.querySelector('.vitrineHero');
    const notice = document.getElementById('ia4WebviewNotice');
    if (hero && notice) {
      hero.before(notice); notice.classList.add('socialSignupNotice');
      notice.querySelector('.ia4WebviewNoticeIcon')?.remove();
      const title = document.getElementById('ia4WebviewNoticeTitle');
      const actions = notice.querySelector('.ia4WebviewNoticeActions');
      const status = document.getElementById('ia4WebviewNoticeHint');
      title.textContent = headline; title.classList.add('socialSignupTitle');
      document.getElementById('ia4WebviewContinue').hidden = true;
      document.getElementById('ia4WebviewCopyLink').hidden = false;
      status.textContent = ''; status.className = 'socialSignupStatus'; status.setAttribute('role', 'status');
      title.parentElement.replaceChildren(title, actions, note(), footer(), status);
    }
    const box = make('aside', '', 'socialSignupNotice'); box.id = 'googleLoginWebviewHelp';
    const title = make('strong', headline, 'socialSignupTitle'); title.tabIndex = -1;
    const actions = make('div', '', 'socialSignupActions');
    const link = make('a', 'Entre com o Google', 'googleLoginWebviewOpen'); link.rel = 'noopener';
    const modalNote = note();
    const measuredDestination = () => window.OmascoteCampaign?.handoff(direct) || direct;
    const destination = () => ia4DestinoContinuarSeguro(measuredDestination());
    updateWebviewHelp = firstArt => {
      if (firstArt) direct.searchParams.set('primeira_arte', '1');
      else direct.searchParams.delete('primeira_arte');
      modalNote.firstElementChild.textContent = firstArt ? 'Clique no som para ouvir' : explanation;
      const external = destination();
      link.href = environment.sistema === 'android' ? ia4IntentChromeParaUrl(external) : external.href;
    };
    updateWebviewHelp(false);
    if (environment.sistema !== 'android') link.target = '_blank';
    const copy = make('button', 'Copiar link'); copy.type = 'button';
    const status = make('small', '', 'socialSignupStatus'); status.setAttribute('role', 'status');
    actions.append(link, copy); box.append(title, actions, modalNote, footer(), status); googleBox.before(box);
    link.addEventListener('click', async event => {
      window.OmascoteCampaign?.action('google');
      window.OmascoteCampaign?.track('navegador_saida',{alvo:'login'}, {immediate:true});
      try { ia4Evento('abriu_navegador_externo_login', { aplicativo:environment.appSocial }); } catch (_) {}
      if (!localStorage.getItem('omascote_token')) return;
      event.preventDefault();
      const target = measuredDestination();
      const handoff = await ia4CriarBrowserHandoff(target);
      ia4NavegarParaDestinoExterno(handoff.ok ? handoff.destino : target);
    });
    copy.addEventListener('click', async () => {
      let target = destination();
      window.OmascoteCampaign?.action('copiar_link');
      if (localStorage.getItem('omascote_token')) {
        const handoff = await ia4CriarBrowserHandoff(measuredDestination());
        if (handoff.ok) target = handoff.destino;
      }
      const copied = await ia4CopiarTextoSeguro(target.href);
      if (copied) window.OmascoteCampaign?.track('link_copiado',{alvo:'login'});
      status.textContent = copied ? 'Link copiado.' : 'Não foi possível copiar o link. Tente novamente.';
      try { ia4Evento('copiou_link_login_externo', { aplicativo:environment.appSocial, sucesso:copied }); } catch (_) {}
    });
  }
  const params = new URLSearchParams(location.search);
  if (!ia4RotaPublicaAtual() && params.get('cadastro') === 'google' && params.get('primeira_arte') !== '1') {
    abrirCadastroVisitanteModal();
    const current = new URL(location.href); current.searchParams.delete('cadastro');
    history.replaceState(history.state, '', current.pathname + current.search + current.hash);
  }
})();
