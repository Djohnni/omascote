/* Selection prepares a draft only. No order or payment is created here. */
(() => {
  'use strict';
  const chat = document.getElementById('integratedChatModal');
  const frame = document.getElementById('integratedChatFrame');
  const anchor = document.getElementById('escudo3dExamples');
  const options = window.OmascoteMascotVideoOptions;
  if (!chat || !frame || !anchor || !Array.isArray(options) || options.length !== 3) return;
  const section = document.createElement('section');
  section.id = 'mascotVideoExamples';
  section.className = 'mascotExamples';
  section.hidden = true;
  section.tabIndex = -1;
  section.setAttribute('aria-labelledby', 'mascotExamplesTitle');
  const escape = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const price = value => new Intl.NumberFormat('pt-BR', {style:'currency',currency:'BRL'}).format(value);
  const icons = {sol:'☀️', chuva:'🌧️', ascensao_epica:'⚡'};
  section.innerHTML = `
    <div class="mascotExamples__heading">
      <div><h2 id="mascotExamplesTitle">Escolha como criar seu mascote</h2><p>Uma imagem ou um dos três modelos de vídeo.</p></div>
      <button class="mascotExamples__close" type="button" data-mascot-close aria-label="Voltar ao mascote">×</button>
    </div>
    <div class="mascotExamples__grid">
      <article class="mascotExamples__card mascotExamples__card--image" data-mascot-option="image">
        <h3>Somente imagem</h3><strong class="mascotExamples__price${window.omascoteTesterAccount?.tester_image_bonus?.remaining > 0 ? ' imagePrice--free' : ''}" data-mascot-image-price data-image-allowance-price="R$ 18,00">${window.omascoteTesterAccount?.tester_image_bonus?.remaining > 0 ? "GRÁTIS" : price(18)}</strong>
        <div class="mascotExamples__media mascotExamples__media--image">
          <img class="mascotExamples__poster" src="/media/vitrine/mascote-lobos-da-serra.webp" alt="Exemplo de imagem do mascote lobo com uniforme e escudo do time" loading="lazy" width="720" height="1280">
        </div>
        <p class="mascotExamples__image-hint" data-mascot-image-hint>Imagem do mascote com uniforme e escudo.</p>
        <button class="mascotExamples__choose" type="button" data-mascot-choice="image">Escolher somente imagem</button>
      </article>${options.map(option => `
      <article class="mascotExamples__card" data-mascot-option="${escape(option.id)}">
        <h3>${escape(option.name)}</h3><strong class="mascotExamples__price">${price(option.price)}</strong>
        <div class="mascotExamples__media mascotExamples__media--${escape(option.id)}">
          ${option.videoSrc ? `<video preload="none" playsinline width="720" height="1280" data-src="${escape(option.videoSrc)}"${option.videoAv1Src ? ` data-av1-src="${escape(option.videoAv1Src)}"` : ''}${option.posterSrc ? ` data-poster="${escape(option.posterSrc)}"` : ''} aria-label="Exemplo de ${escape(option.name)}"></video><button class="mascotExamples__play videoPreviewPlay" type="button" data-mascot-play aria-label="Assistir ao exemplo de ${escape(option.name)}"><span class="videoPreviewPlay__icon" aria-hidden="true"></span><span class="videoPreviewPlay__label" aria-hidden="true">VÍDEO</span></button>` : option.posterSrc ? `<img class="mascotExamples__poster" src="${escape(option.posterSrc)}" alt="Exemplo de mascote na chuva" loading="lazy" width="941" height="1672"><span class="mascotExamples__video-soon">Vídeo em breve</span>` : `<div class="mascotExamples__placeholder"><span aria-hidden="true">${icons[option.id] || '▶'}</span><span>Exemplo em breve</span></div>`}
        </div>
        <p class="mascotExamples__status" role="status"></p>
        <button class="mascotExamples__choose" type="button" data-mascot-choice="${escape(option.id)}">Escolher ${escape(option.name)}</button>
      </article>`).join('')}
    </div>
    <p class="mascotExamples__pending">Escolha somente a imagem ou toque em Assistir para conhecer os modelos de vídeo.</p>`;
  anchor.before(section);
  let onSelect = null, onCancel = null, preserveOnFrameLoad = false;
  const videos = [...section.querySelectorAll('video')];
  videos.forEach(video => {
    if (video.dataset.av1Src && video.canPlayType?.('video/mp4; codecs="av01.0.05M.08, mp4a.40.2"') === 'probably') {
      video.dataset.fallbackSrc = video.dataset.src;
      video.dataset.src = video.dataset.av1Src;
    }
  });
  const cachedVideos = new Map(), requestedVideos = new Set(), failedPrefetches = new Set(), playbackIntent = new Map();
  let activeVideo = null, prefetchJob = null, prefetchEnabled = false;
  const motion = () => matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
  const pauseAll = () => videos.forEach(video => {playbackIntent.set(video,false);video.pause();});
  const canPrefetch = () => prefetchEnabled && !section.hidden && !document.hidden && activeVideo;
  function stopPrefetch() {
    // Keep the job until its promise settles: even a slow abort cannot start a second fetch.
    prefetchJob?.controller.abort();
  }
  function fallbackVideo(video) {
    if (!video.dataset.fallbackSrc) return false;
    video.dataset.src = video.dataset.fallbackSrc;
    delete video.dataset.fallbackSrc;
    if (prefetchJob?.video === video) stopPrefetch();
    const cached = cachedVideos.get(video);
    cachedVideos.delete(video);
    if (cached) URL.revokeObjectURL(cached);
    return true;
  }
  async function prefetchNext() {
    if (prefetchJob || !canPrefetch()) return;
    const video = videos.find(item => item !== activeVideo && !requestedVideos.has(item) &&
      !cachedVideos.has(item) && !failedPrefetches.has(item));
    if (!video) return;
    const job = {video, src:video.dataset.src, controller:new AbortController()};
    prefetchJob = job;
    try {
      const response = await fetch(job.src, {signal:job.controller.signal, cache:'force-cache'});
      if (!response.ok) throw new Error('Video unavailable');
      const blob = await response.blob();
      if (job.controller.signal.aborted || prefetchJob !== job || requestedVideos.has(video) || video.dataset.src !== job.src) return;
      if (!blob.size) throw new Error('Empty video');
      // Do not change a media element's source while the customer is interacting with it.
      cachedVideos.set(video, URL.createObjectURL(blob));
    } catch {
      if (!job.controller.signal.aborted) {
        fallbackVideo(video);
        failedPrefetches.add(video);
      }
    } finally {
      if (prefetchJob === job) prefetchJob = null;
      if (canPrefetch()) void prefetchNext();
    }
  }
  function selectVideo(video) {
    if (activeVideo !== video) {prefetchEnabled = false;stopPrefetch();}
    activeVideo = video;
    requestedVideos.add(video);
    videos.forEach(other => {if (other !== video) {playbackIntent.set(other,false);other.pause();}});
  }
  function close({returnToForm = false} = {}) {
    if (section.hidden) return;
    const returnToFrame = returnToForm || !onCancel;
    prefetchEnabled = false;
    stopPrefetch();
    pauseAll();
    section.hidden = true;
    onSelect = null;
    onCancel = null;
    preserveOnFrameLoad = false;
    if (returnToFrame) {
      frame.focus({preventScroll:true});
      chat.scrollIntoView({behavior:motion(),block:'start'});
    }
  }
  function cancel() {
    const callback = onCancel;
    close();
    callback?.();
  }
  window.OmascoteMascotExamples = Object.freeze({
    options,
    open(callback, settings = {}) {
      if (typeof callback !== 'function') return false;
      onSelect = callback;
      onCancel = typeof settings.onCancel === 'function' ? settings.onCancel : null;
      preserveOnFrameLoad = settings.preserveOnFrameLoad === true;
      prefetchEnabled = false;
      stopPrefetch();
      pauseAll();
      section.hidden = false;
      chat.classList.remove('is-expanded');
      document.body.classList.remove('integratedChatOpen');
      // Opening loads only posters. Background video transfers start after actual playback.
      videos.forEach(video => { if (!video.poster && video.dataset.poster) video.poster = video.dataset.poster; });
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (section.hidden) return;
        section.focus({preventScroll:true});
        section.scrollIntoView({behavior:motion(),block:'start'});
      }));
      return true;
    },
    close
  });
  section.querySelector('[data-mascot-close]').addEventListener('click',cancel);
  section.addEventListener('keydown',event => {if (event.key === 'Escape') {event.preventDefault();cancel();}});
  section.querySelectorAll('[data-mascot-choice]').forEach(button => button.addEventListener('click',() => {
    const choice = button.dataset.mascotChoice;
    if (!onSelect || (choice !== 'image' && !options.some(option => option.id === choice))) return;
    if (onSelect(choice) !== false) {
      window.OmascoteCampaign?.track('modelo',{produto:'mascote_uniforme',formato:choice === 'image' ? 'imagem' : 'video',versao:choice});
      close({returnToForm:true});
    }
  }));
  section.querySelectorAll('[data-mascot-play]').forEach(button => {
    const card = button.closest('article'), video = card.querySelector('video'), status = card.querySelector('[role="status"]');
    let failedPlayback = false, playAttempt = 0;
    const allowRetry = () => {failedPlayback = true;button.hidden = false;};
    const showError = error => {
      if (error?.name === 'AbortError') return;
      if (fallbackVideo(video)) {
        ++playAttempt;allowRetry();
        if (activeVideo === video && !section.hidden && !document.hidden && playbackIntent.get(video) && !video.ended) {
          prefetchEnabled = false;stopPrefetch();
          startPlayback();
          return;
        }
      }
      if (activeVideo !== video || section.hidden || document.hidden) return;
      allowRetry();status.textContent = 'Não foi possível carregar o exemplo. Tente novamente.';
    };
    const startPlayback = () => {
      status.textContent = '';
      if (failedPlayback || video.error) {
        const cached = cachedVideos.get(video);
        cachedVideos.delete(video);
        video.src = video.dataset.src;
        if (cached) URL.revokeObjectURL(cached);
        video.load();
        failedPlayback = false;
      } else if (!video.getAttribute('src')) video.src = cachedVideos.get(video) || video.dataset.src;
      video.controls = true;button.hidden = true;
      const attempt = ++playAttempt;
      // Keep play in the click gesture; awaiting a pending download would break mobile playback.
      try {
        Promise.resolve(video.play()).catch(error => {if (attempt === playAttempt) showError(error);});
      } catch (error) {if (attempt === playAttempt) showError(error);}
    };
    button.addEventListener('click',() => {playbackIntent.set(video,true);selectVideo(video);startPlayback();});
    video.addEventListener('error',() => {if (video.error && requestedVideos.has(video)) {allowRetry();showError();}});
    video.addEventListener('play',() => {
      if (!video.paused && !section.hidden && !document.hidden) {playbackIntent.set(video,true);selectVideo(video);}
    });
    // Decoder failure may pause the element itself; only an ordinary pause cancels user intent.
    video.addEventListener('pause',() => {if (video.paused && !video.error) playbackIntent.set(video,false);});
    video.addEventListener('ended',() => playbackIntent.set(video,false));
    video.addEventListener('playing',() => {
      if (activeVideo !== video || section.hidden || document.hidden) {video.pause();return;}
      if (video.paused || video.ended) return;
      button.hidden = true;status.textContent = '';
      prefetchEnabled = true;
      void prefetchNext();
    });
  });
  document.addEventListener('visibilitychange',() => {
    if (document.hidden) {prefetchEnabled = false;stopPrefetch();pauseAll();}
    else if (canPrefetch()) void prefetchNext();
  });
  window.addEventListener('pagehide',event => {
    prefetchEnabled = false;
    stopPrefetch();pauseAll();
    if (!event.persisted) {
      cachedVideos.forEach(url => URL.revokeObjectURL(url));
      cachedVideos.clear();
    }
  });
  frame.addEventListener('load',() => {if (!section.hidden && !preserveOnFrameLoad) close();});
})();
