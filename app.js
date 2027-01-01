(() => {
  'use strict';

  const FALLBACK_CONFIG = {
    version: '0.2',
    updatedAt: 'locale',
    live: [
      {
        id: 'videolina',
        name: 'Videolina',
        subtitle: 'Diretta TV · Dailymotion Embed',
        logo: 'assets/logo_videolina.png',
        badge: 'LIVE',
        type: 'iframe',
        url: 'https://geo.dailymotion.com/player/x1jo48.html?video=k5IzEKA6K34xZiEXbVm&autoplay=1',
        fallbackEmbedUrl: 'https://www.videolina.it/',
        pageUrl: 'https://www.videolina.it/',
        sourceLabel: 'Player Dailymotion',
        fallbackLabel: 'Sito ufficiale'
      },
      {
        id: 'sardegna1',
        name: 'Sardegna 1',
        subtitle: 'Diretta TV · Dailymotion Embed',
        logo: 'assets/logo_sardegna1.png',
        badge: 'LIVE',
        type: 'iframe',
        url: 'https://geo.dailymotion.com/player/x1jr3i.html?video=x893du6&autoplay=1',
        fallbackEmbedUrl: 'https://sardegna1.it/live/diretta-live/',
        pageUrl: 'https://sardegna1.it/live/diretta-live/',
        sourceLabel: 'Player Dailymotion',
        fallbackLabel: 'Sito ufficiale'
      },
      {
        id: 'uno4',
        name: 'Uno4',
        subtitle: 'Diretta HD · HLS / Fallback Sito',
        logo: 'assets/logo_uno4.png',
        badge: 'LIVE',
        type: 'hls',
        url: 'https://cdn.uno4.it/index.m3u8',
        fallbackEmbedUrl: 'https://uno4.it/diretta/',
        pageUrl: 'https://uno4.it/diretta/',
        sourceLabel: 'HLS diretto',
        fallbackLabel: 'Sito ufficiale'
      }
    ],
    ondemand: [
      {
        id: 'videolina-tg',
        name: 'Videolina TG',
        subtitle: 'Repliche ed edizioni del telegiornale',
        logo: 'assets/logo_videolina.png',
        badge: 'TG VOD',
        accent: 'amber',
        type: 'vod',
        sourceKey: 'videolina-tg',
        pageUrl: 'https://www.videolina.it/tg/edizioni'
      },
      {
        id: 'catalan-tv',
        name: 'Catalan TV',
        subtitle: 'TG del giorno on demand da Alghero',
        logo: 'assets/logo_catalantv.png',
        badge: 'TG VOD',
        accent: 'teal',
        type: 'vod',
        sourceKey: 'catalan-tv',
        pageUrl: 'https://www.catalantv.it/category/tg-del-giorno/'
      }
    ]
  };

  // Elementi DOM
  const appShell = document.getElementById('app');
  const sidebarBackdrop = document.getElementById('sidebar-backdrop');
  const btnToggleSidebar = document.getElementById('btn-toggle-sidebar');
  const btnCloseSidebar = document.getElementById('btn-close-sidebar');
  const btnVodBack = document.getElementById('btn-vod-back');
  const liveListEl = document.getElementById('live-list');
  const vodListEl = document.getElementById('vod-list');
  const welcomeScreen = document.getElementById('welcome-screen');
  const welcomeGrid = document.getElementById('welcome-grid');
  const configDot = document.getElementById('config-dot');
  const configStatusText = document.getElementById('config-status-text');

  const vodBrowser = document.getElementById('vod-browser');
  const vodBrowserTitle = document.getElementById('vod-browser-title');
  const vodBrowserMeta = document.getElementById('vod-browser-meta');
  const vodGrid = document.getElementById('vod-grid');
  const vodEmpty = document.getElementById('vod-empty');
  const vodEmptyTitle = document.getElementById('vod-empty-title');
  const vodEmptyMsg = document.getElementById('vod-empty-msg');
  const btnVodRefresh = document.getElementById('btn-vod-refresh');
  const btnVodExternal = document.getElementById('btn-vod-external');
  const btnVodEmptyLink = document.getElementById('btn-vod-empty-link');

  const playerStage = document.getElementById('player-stage');
  const nowDot = document.getElementById('now-dot');
  const nowTitle = document.getElementById('now-title');
  const nowMode = document.getElementById('now-mode');
  const btnSwitchSource = document.getElementById('btn-switch-source');
  const btnSwitchLabel = document.getElementById('btn-switch-label');
  const btnReload = document.getElementById('btn-reload');
  const btnFullscreen = document.getElementById('btn-fullscreen');
  const btnOpenSite = document.getElementById('btn-open-site');

  const iframeEl = document.getElementById('player-iframe');
  const videoEl = document.getElementById('player-video');
  const btnUnmutePlay = document.getElementById('btn-unmute-play');
  const loadingPill = document.getElementById('loading-pill');
  const loadingText = document.getElementById('loading-text');

  const fallbackPanel = document.getElementById('fallback-panel');
  const fallbackTitle = document.getElementById('fallback-title');
  const fallbackMessage = document.getElementById('fallback-message');
  const btnFallbackEmbed = document.getElementById('btn-fallback-embed');
  const btnFallbackRetry = document.getElementById('btn-fallback-retry');
  const btnFallbackExternal = document.getElementById('btn-fallback-external');
  const toastEl = document.getElementById('toast');

  // Stato
  let config = FALLBACK_CONFIG;
  let vodData = null;
  let currentChannel = null;       // live channel o oggetto temporaneo episodio VOD
  let currentVodSource = null;     // voce ondemand attiva (videolina-tg / catalan-tv)
  let viewingVodEpisode = false;
  let useFallbackSource = false;
  let hlsInstance = null;
  let loadingTimer = null;
  let toastTimer = null;
  let playbackGeneration = 0;

  function safeHttpUrl(raw) {
    if (!raw || typeof raw !== 'string') return '';
    try {
      const parsed = new URL(raw, window.location.href);
      return (parsed.protocol === 'https:' || parsed.protocol === 'http:') ? parsed.href : '';
    } catch {
      return '';
    }
  }

  function isNarrowScreen() {
    return window.matchMedia('(max-width: 860px)').matches;
  }

  function showToast(msg, durationMs = 2600) {
    toastEl.textContent = msg;
    toastEl.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.add('hidden'), durationMs);
  }

  function showLoading(msg = 'Caricamento in corso…', autoHideMs = 7000) {
    loadingText.textContent = msg;
    loadingPill.classList.remove('hidden');
    clearTimeout(loadingTimer);
    if (autoHideMs > 0) {
      loadingTimer = setTimeout(() => loadingPill.classList.add('hidden'), autoHideMs);
    }
  }

  function hideLoading() {
    clearTimeout(loadingTimer);
    loadingPill.classList.add('hidden');
  }

  function toggleSidebar(forceOpen) {
    if (isNarrowScreen()) {
      const open = typeof forceOpen === 'boolean'
        ? forceOpen
        : !appShell.classList.contains('mobile-sidebar-open');
      appShell.classList.toggle('mobile-sidebar-open', open);
    } else {
      const collapse = typeof forceOpen === 'boolean'
        ? !forceOpen
        : !appShell.classList.contains('sidebar-collapsed');
      appShell.classList.toggle('sidebar-collapsed', collapse);
    }
  }

  function stopAllMedia() {
    playbackGeneration += 1;
    hideLoading();
    btnUnmutePlay.classList.add('hidden');
    fallbackPanel.classList.add('hidden');

    if (hlsInstance) {
      try { hlsInstance.destroy(); } catch { /* ignore */ }
      hlsInstance = null;
    }

    try {
      videoEl.pause();
      videoEl.removeAttribute('src');
      videoEl.load();
    } catch { /* ignore */ }
    videoEl.classList.add('hidden');

    iframeEl.src = 'about:blank';
    iframeEl.classList.add('hidden');
  }

  function updateActiveButtons() {
    liveListEl.querySelectorAll('.channel-item').forEach((btn) => {
      const isActive = !currentVodSource && currentChannel && btn.dataset.id === currentChannel.id;
      btn.classList.toggle('active', Boolean(isActive));
    });
    vodListEl.querySelectorAll('.channel-item').forEach((btn) => {
      const isActive = Boolean(currentVodSource && btn.dataset.id === currentVodSource.id);
      btn.classList.toggle('active', isActive);
    });
  }

  function updateTopBar(channel, modeText, isVod = false) {
    nowTitle.textContent = channel.name;
    nowDot.classList.remove('hidden');
    nowDot.classList.toggle('vod-dot', isVod);
    nowDot.classList.toggle('teal', isVod && currentVodSource && currentVodSource.accent === 'teal');

    nowMode.textContent = modeText;
    nowMode.classList.remove('hidden');
    btnReload.classList.remove('hidden');
    btnVodBack.classList.toggle('hidden', !viewingVodEpisode);

    const siteUrl = safeHttpUrl(channel.pageUrl || channel.url);
    if (siteUrl) {
      btnOpenSite.href = siteUrl;
      btnOpenSite.classList.remove('hidden');
    } else {
      btnOpenSite.classList.add('hidden');
    }

    const hasFallback = Boolean(safeHttpUrl(channel.fallbackEmbedUrl));
    if (hasFallback) {
      btnSwitchSource.classList.remove('hidden');
      btnSwitchLabel.textContent = useFallbackSource
        ? (channel.sourceLabel || 'Player')
        : (channel.fallbackLabel || 'Sito');
      btnSwitchSource.title = useFallbackSource
        ? 'Torna alla sorgente principale'
        : 'Passa alla pagina ufficiale nell’iframe';
    } else {
      btnSwitchSource.classList.add('hidden');
    }
  }

  function showFallbackOverlay(channel, title, message) {
    hideLoading();
    btnUnmutePlay.classList.add('hidden');
    fallbackTitle.textContent = title;
    fallbackMessage.textContent = message;

    const fbUrl = safeHttpUrl(channel.fallbackEmbedUrl);
    btnFallbackEmbed.classList.toggle('hidden', !fbUrl);
    btnFallbackRetry.classList.toggle('hidden', channel.type !== 'hls' && channel.type !== 'mp4');

    const extUrl = safeHttpUrl(channel.pageUrl || channel.url);
    if (extUrl) {
      btnFallbackExternal.href = extUrl;
      btnFallbackExternal.classList.remove('hidden');
    } else {
      btnFallbackExternal.classList.add('hidden');
    }
    fallbackPanel.classList.remove('hidden');
  }

  function playIframe(url, channel, modeText, isVod = false) {
    const validUrl = safeHttpUrl(url);
    if (!validUrl) {
      showFallbackOverlay(channel, 'Indirizzo non valido', 'Controlla l’URL nella configurazione.');
      return;
    }
    const gen = playbackGeneration;
    welcomeScreen.classList.add('hidden');
    vodBrowser.classList.add('hidden');
    iframeEl.classList.remove('hidden');
    updateTopBar(channel, modeText, isVod);
    showLoading(`Apertura ${channel.name}…`, 6000);

    iframeEl.onload = () => {
      if (gen === playbackGeneration) hideLoading();
    };
    iframeEl.src = validUrl;
  }

  function attemptVideoPlay(gen) {
    const promise = videoEl.play();
    if (promise && typeof promise.then === 'function') {
      promise
        .then(() => { if (gen === playbackGeneration) btnUnmutePlay.classList.add('hidden'); })
        .catch(() => { if (gen === playbackGeneration) btnUnmutePlay.classList.remove('hidden'); });
    }
  }

  function playMp4(url, channel, isVod = false) {
    const validUrl = safeHttpUrl(url);
    if (!validUrl) {
      showFallbackOverlay(channel, 'Video non valido', 'Indirizzo video non raggiungibile.');
      return;
    }
    const gen = playbackGeneration;
    welcomeScreen.classList.add('hidden');
    vodBrowser.classList.add('hidden');
    videoEl.classList.remove('hidden');
    updateTopBar(channel, 'VIDEO MP4', isVod);
    showLoading(`Avvio ${channel.name}…`, 9000);

    videoEl.src = validUrl;
    videoEl.onloadedmetadata = () => {
      if (gen !== playbackGeneration) return;
      hideLoading();
      attemptVideoPlay(gen);
    };
    videoEl.onerror = () => {
      if (gen !== playbackGeneration) return;
      videoEl.classList.add('hidden');
      showFallbackOverlay(
        channel,
        'Video non riproducibile direttamente',
        'Il server potrebbe bloccare la riproduzione diretta dal browser. Puoi provare la pagina ufficiale qui dentro o in una nuova scheda.'
      );
    };
  }

  function playHls(url, channel, isVod = false) {
    const validUrl = safeHttpUrl(url);
    if (!validUrl) {
      showFallbackOverlay(channel, 'Flusso HLS non valido', 'Controlla il link .m3u8 nella configurazione.');
      return;
    }
    const gen = playbackGeneration;
    welcomeScreen.classList.add('hidden');
    vodBrowser.classList.add('hidden');
    videoEl.classList.remove('hidden');
    showLoading(`Connessione HLS a ${channel.name}…`, 9000);

    const canNativeHls = Boolean(videoEl.canPlayType('application/vnd.apple.mpegurl'));
    const canHlsJs = Boolean(window.Hls && window.Hls.isSupported());

    if (canHlsJs) {
      updateTopBar(channel, 'HLS.JS', isVod);
      let netRetries = 0;
      let mediaRetries = 0;

      const hls = new window.Hls({
        enableWorker: true,
        lowLatencyMode: false,
        backBufferLength: 30,
        manifestLoadingTimeOut: 10000,
        levelLoadingTimeOut: 10000
      });
      hlsInstance = hls;

      hls.on(window.Hls.Events.MANIFEST_PARSED, () => {
        if (gen !== playbackGeneration) return;
        hideLoading();
        attemptVideoPlay(gen);
      });

      hls.on(window.Hls.Events.ERROR, (_event, data) => {
        if (gen !== playbackGeneration || !data || !data.fatal) return;
        if (data.type === window.Hls.ErrorTypes.NETWORK_ERROR && netRetries < 1) {
          netRetries += 1;
          showLoading(`Riconnessione ${channel.name}…`, 7000);
          hls.startLoad();
          return;
        }
        if (data.type === window.Hls.ErrorTypes.MEDIA_ERROR && mediaRetries < 1) {
          mediaRetries += 1;
          hls.recoverMediaError();
          return;
        }
        try { hls.destroy(); } catch { /* ignore */ }
        hlsInstance = null;
        videoEl.classList.add('hidden');
        showFallbackOverlay(
          channel,
          `${channel.name}: flusso HLS bloccato`,
          'Il server .m3u8 non autorizza la lettura dal browser (probabile blocco CORS) oppure non risponde.'
        );
      });

      hls.loadSource(validUrl);
      hls.attachMedia(videoEl);
      return;
    }

    if (canNativeHls) {
      updateTopBar(channel, 'HLS NATIVO', isVod);
      videoEl.src = validUrl;
      videoEl.onloadedmetadata = () => {
        if (gen !== playbackGeneration) return;
        hideLoading();
        attemptVideoPlay(gen);
      };
      videoEl.onerror = () => {
        if (gen !== playbackGeneration) return;
        videoEl.classList.add('hidden');
        showFallbackOverlay(
          channel,
          `${channel.name}: flusso HLS non disponibile`,
          'Impossibile aprire lo stream diretto in questo browser. Prova la pagina ufficiale.'
        );
      };
      return;
    }

    videoEl.classList.add('hidden');
    showFallbackOverlay(
      channel,
      'HLS non supportato in questo browser',
      'La libreria hls.js non è stata caricata e questo browser non riproduce .m3u8 nativamente.'
    );
  }

  function selectChannel(channel, fallbackMode = false, keepVodContext = false) {
    if (!channel) return;
    if (!keepVodContext) {
      currentVodSource = null;
      viewingVodEpisode = false;
    } else {
      viewingVodEpisode = true;
    }
    currentChannel = channel;
    useFallbackSource = fallbackMode;
    stopAllMedia();
    updateActiveButtons();

    if (isNarrowScreen()) {
      toggleSidebar(false);
    }

    if (fallbackMode && safeHttpUrl(channel.fallbackEmbedUrl)) {
      playIframe(channel.fallbackEmbedUrl, channel, 'SITO (IFRAME)', keepVodContext);
      return;
    }

    if (channel.type === 'hls') {
      playHls(channel.url, channel, keepVodContext);
    } else if (channel.type === 'mp4') {
      playMp4(channel.url, channel, keepVodContext);
    } else {
      playIframe(channel.url, channel, channel.sourceLabel ? channel.sourceLabel.toUpperCase() : 'EMBED', keepVodContext);
    }
  }

  function detectVodMedia(item) {
    const media = safeHttpUrl(item.mediaUrl || '');
    const embed = safeHttpUrl(item.embedUrl || '');
    const page = safeHttpUrl(item.pageUrl || item.url || '');

    if (media) {
      if (media.toLowerCase().includes('.m3u8')) {
        return { type: 'hls', url: media, label: 'HLS' };
      }
      return { type: 'mp4', url: media, label: 'MP4' };
    }
    if (embed) {
      return { type: 'iframe', url: embed, label: 'EMBED' };
    }
    if (page) {
      return { type: 'iframe', url: page, label: 'PAGINA' };
    }
    return { type: 'iframe', url: '', label: 'N/D' };
  }

  function playVodItem(item, sourceEntry) {
    const detected = detectVodMedia(item);
    const epChannel = {
      id: `${sourceEntry.id}-ep`,
      name: item.title || sourceEntry.name,
      type: detected.type,
      url: detected.url,
      fallbackEmbedUrl: item.pageUrl || sourceEntry.pageUrl || '',
      pageUrl: item.pageUrl || sourceEntry.pageUrl || '',
      sourceLabel: detected.label,
      fallbackLabel: 'Pagina'
    };
    selectChannel(epChannel, false, true);
  }

  async function loadVodData(force = false) {
    if (vodData && !force) return vodData;
    try {
      const res = await fetch(`./vod.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      vodData = await res.json();
    } catch {
      vodData = null;
    }
    return vodData;
  }

  function renderVodBrowser(sourceEntry) {
    const key = sourceEntry.sourceKey || sourceEntry.id;
    const srcBlock = vodData && vodData.sources ? vodData.sources[key] : null;
    const items = srcBlock && Array.isArray(srcBlock.items) ? srcBlock.items : [];
    const extUrl = safeHttpUrl(sourceEntry.pageUrl || (srcBlock && srcBlock.pageUrl) || '');

    vodBrowserTitle.textContent = sourceEntry.name;
    btnVodExternal.href = extUrl || '#';
    btnVodEmptyLink.href = extUrl || '#';

    if (vodData && vodData.updatedAt) {
      vodBrowserMeta.textContent = `Aggiornato: ${vodData.updatedAt} · ${items.length} edizioni`;
    } else {
      vodBrowserMeta.textContent = 'In attesa del primo aggiornamento automatico';
    }

    vodGrid.textContent = '';

    if (items.length === 0) {
      vodEmpty.classList.remove('hidden');
      vodEmptyTitle.textContent = vodData
        ? `Nessuna edizione trovata per ${sourceEntry.name}`
        : 'File vod.json non ancora pronto';
      return;
    }

    vodEmpty.classList.add('hidden');
    const isTeal = sourceEntry.accent === 'teal';

    items.forEach((item) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `vod-card ${isTeal ? 'accent-teal' : 'accent-amber'}`;

      const top = document.createElement('div');
      top.className = 'vod-card-top';

      const dateEl = document.createElement('span');
      dateEl.className = 'vod-card-date';
      dateEl.textContent = item.date || 'Recente';
      top.appendChild(dateEl);

      const detected = detectVodMedia(item);
      const typeEl = document.createElement('span');
      typeEl.className = `vod-card-type ${isTeal ? 'teal' : 'amber'}`;
      typeEl.textContent = detected.label;
      top.appendChild(typeEl);

      const titleEl = document.createElement('h3');
      titleEl.className = 'vod-card-title';
      titleEl.textContent = item.title || sourceEntry.name;

      const actionEl = document.createElement('div');
      actionEl.className = 'vod-card-action';
      actionEl.textContent = '▶ Guarda qui';

      card.appendChild(top);
      card.appendChild(titleEl);
      card.appendChild(actionEl);
      card.addEventListener('click', () => playVodItem(item, sourceEntry));
      vodGrid.appendChild(card);
    });
  }

  async function openVodSection(sourceEntry, forceReload = false) {
    currentVodSource = sourceEntry;
    currentChannel = null;
    viewingVodEpisode = false;
    useFallbackSource = false;

    stopAllMedia();
    welcomeScreen.classList.add('hidden');
    vodBrowser.classList.remove('hidden');
    updateActiveButtons();

    nowTitle.textContent = sourceEntry.name;
    nowDot.classList.remove('hidden');
    nowDot.classList.add('vod-dot');
    nowDot.classList.toggle('teal', sourceEntry.accent === 'teal');
    nowMode.textContent = 'ON DEMAND';
    nowMode.classList.remove('hidden');
    btnVodBack.classList.add('hidden');
    btnSwitchSource.classList.add('hidden');
    btnReload.classList.add('hidden');

    const siteUrl = safeHttpUrl(sourceEntry.pageUrl || '');
    if (siteUrl) {
      btnOpenSite.href = siteUrl;
      btnOpenSite.classList.remove('hidden');
    } else {
      btnOpenSite.classList.add('hidden');
    }

    if (isNarrowScreen()) {
      toggleSidebar(false);
    }

    showLoading(`Caricamento ${sourceEntry.name}…`, 5000);
    await loadVodData(forceReload);
    hideLoading();
    renderVodBrowser(sourceEntry);
  }

  function createLogoPill(src, alt, className) {
    const pill = document.createElement('div');
    pill.className = className;
    const img = document.createElement('img');
    img.src = safeHttpUrl(src) || 'assets/favicon.png';
    img.alt = alt;
    img.loading = 'lazy';
    pill.appendChild(img);
    return pill;
  }

  function renderLists() {
    liveListEl.textContent = '';
    vodListEl.textContent = '';
    welcomeGrid.textContent = '';

    (config.live || []).forEach((ch, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'channel-item';
      btn.dataset.id = ch.id;
      btn.title = `${ch.name} (tasto ${idx + 1})`;
      btn.appendChild(createLogoPill(ch.logo, ch.name, 'logo-pill'));

      const meta = document.createElement('div');
      meta.className = 'channel-meta';

      const nameRow = document.createElement('div');
      nameRow.className = 'channel-name-row';

      const nameEl = document.createElement('span');
      nameEl.className = 'channel-name';
      nameEl.textContent = ch.name;
      nameRow.appendChild(nameEl);

      const badge = document.createElement('span');
      badge.className = 'badge';
      badge.textContent = ch.badge || 'LIVE';
      nameRow.appendChild(badge);

      const subEl = document.createElement('div');
      subEl.className = 'channel-sub';
      subEl.textContent = ch.subtitle || 'Diretta TV';

      meta.appendChild(nameRow);
      meta.appendChild(subEl);
      btn.appendChild(meta);
      btn.addEventListener('click', () => selectChannel(ch, false, false));
      liveListEl.appendChild(btn);

      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'welcome-card';
      card.appendChild(createLogoPill(ch.logo, ch.name, 'welcome-logo-pill'));

      const cTitle = document.createElement('div');
      cTitle.className = 'welcome-card-title';
      cTitle.textContent = ch.name;
      card.appendChild(cTitle);

      const cSub = document.createElement('div');
      cSub.className = 'welcome-card-sub';
      cSub.textContent = ch.subtitle || 'Diretta TV';
      card.appendChild(cSub);

      card.addEventListener('click', () => selectChannel(ch, false, false));
      welcomeGrid.appendChild(card);
    });

    (config.ondemand || []).forEach((item) => {
      if (item.type === 'vod') {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `channel-item ${item.accent === 'teal' ? 'accent-teal' : 'accent-amber'}`;
        btn.dataset.id = item.id;
        btn.appendChild(createLogoPill(item.logo, item.name, 'logo-pill'));

        const meta = document.createElement('div');
        meta.className = 'channel-meta';

        const nameRow = document.createElement('div');
        nameRow.className = 'channel-name-row';

        const nameEl = document.createElement('span');
        nameEl.className = 'channel-name';
        nameEl.textContent = item.name;
        nameRow.appendChild(nameEl);

        const badge = document.createElement('span');
        badge.className = `badge ${item.accent === 'teal' ? 'teal' : 'amber'}`;
        badge.textContent = item.badge || 'TG VOD';
        nameRow.appendChild(badge);

        const subEl = document.createElement('div');
        subEl.className = 'channel-sub';
        subEl.textContent = item.subtitle || 'On demand';

        meta.appendChild(nameRow);
        meta.appendChild(subEl);
        btn.appendChild(meta);
        btn.addEventListener('click', () => openVodSection(item, false));
        vodListEl.appendChild(btn);
      } else {
        const link = document.createElement('a');
        link.className = `channel-item ${item.accent === 'teal' ? 'accent-teal' : 'accent-amber'}`;
        link.href = safeHttpUrl(item.url || item.pageUrl) || '#';
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.appendChild(createLogoPill(item.logo, item.name, 'logo-pill'));

        const meta = document.createElement('div');
        meta.className = 'channel-meta';
        const nameRow = document.createElement('div');
        nameRow.className = 'channel-name-row';
        const nameEl = document.createElement('span');
        nameEl.className = 'channel-name';
        nameEl.textContent = item.name;
        nameRow.appendChild(nameEl);
        const badge = document.createElement('span');
        badge.className = `badge ${item.accent === 'teal' ? 'teal' : 'amber'}`;
        badge.textContent = item.badge || 'SITO ↗';
        nameRow.appendChild(badge);
        const subEl = document.createElement('div');
        subEl.className = 'channel-sub';
        subEl.textContent = item.subtitle || 'On demand';
        meta.appendChild(nameRow);
        meta.appendChild(subEl);
        link.appendChild(meta);
        vodListEl.appendChild(link);
      }
    });

    updateActiveButtons();
  }

  function requestFullscreenToggle() {
    const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
    if (fsEl) {
      const exitFn = document.exitFullscreen || document.webkitExitFullscreen;
      if (exitFn) exitFn.call(document).catch(() => {});
      return;
    }

    const reqFn = playerStage.requestFullscreen || playerStage.webkitRequestFullscreen;
    if (!reqFn) {
      showToast('Schermo intero non supportato: usa l’icona ⛶ dentro il player video.');
      return;
    }

    Promise.resolve(reqFn.call(playerStage))
      .then(() => {
        if (!isNarrowScreen() && !appShell.classList.contains('sidebar-collapsed')) {
          appShell.classList.add('sidebar-collapsed');
        }
      })
      .catch(() => {
        showToast('Usa l’icona schermo intero direttamente nel player video.');
      });
  }

  async function loadConfig() {
    try {
      const res = await fetch(`./channels.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (!Array.isArray(data.live) || data.live.length === 0) {
        throw new Error('Formato channels.json non valido');
      }
      config = data;
      configDot.className = 'status-dot ok';
      configStatusText.textContent = `Lista channels.json · ${data.updatedAt || 'ok'}`;
    } catch {
      config = FALLBACK_CONFIG;
      configDot.className = 'status-dot warn';
      configStatusText.textContent = 'Lista di riserva locale (offline o file://)';
    }
    renderLists();
  }

  // Eventi
  btnToggleSidebar.addEventListener('click', () => toggleSidebar());
  btnCloseSidebar.addEventListener('click', () => toggleSidebar(false));
  sidebarBackdrop.addEventListener('click', () => toggleSidebar(false));

  btnVodBack.addEventListener('click', () => {
    if (currentVodSource) {
      openVodSection(currentVodSource, false);
    }
  });

  btnVodRefresh.addEventListener('click', () => {
    if (currentVodSource) {
      showToast('Aggiorno elenco On Demand…', 1800);
      openVodSection(currentVodSource, true);
    }
  });

  btnReload.addEventListener('click', () => {
    if (!currentChannel) return;
    showToast(`Ricarico ${currentChannel.name}…`, 1800);
    selectChannel(currentChannel, useFallbackSource, viewingVodEpisode);
  });

  btnSwitchSource.addEventListener('click', () => {
    if (!currentChannel) return;
    const nextFallback = !useFallbackSource;
    selectChannel(currentChannel, nextFallback, viewingVodEpisode);
    showToast(
      nextFallback
        ? `Apro la pagina ufficiale di ${currentChannel.name}`
        : `Torno a ${currentChannel.sourceLabel || 'sorgente principale'}`
    );
  });

  btnFullscreen.addEventListener('click', requestFullscreenToggle);

  btnUnmutePlay.addEventListener('click', () => {
    videoEl.muted = false;
    videoEl.play()
      .then(() => btnUnmutePlay.classList.add('hidden'))
      .catch(() => showToast('Premi Play sui controlli del video.'));
  });

  btnFallbackEmbed.addEventListener('click', () => {
    if (currentChannel) selectChannel(currentChannel, true, viewingVodEpisode);
  });

  btnFallbackRetry.addEventListener('click', () => {
    if (currentChannel) selectChannel(currentChannel, false, viewingVodEpisode);
  });

  document.addEventListener('keydown', (ev) => {
    if (ev.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(ev.target.tagName)) return;

    if (ev.key === 'm' || ev.key === 'M') {
      toggleSidebar();
    } else if (ev.key === 'f' || ev.key === 'F') {
      requestFullscreenToggle();
    } else if (ev.key === 'r' || ev.key === 'R') {
      if (currentChannel) selectChannel(currentChannel, useFallbackSource, viewingVodEpisode);
    } else if (ev.key === 'Backspace' && viewingVodEpisode && currentVodSource) {
      ev.preventDefault();
      openVodSection(currentVodSource, false);
    } else if (/^[1-9]$/.test(ev.key)) {
      const idx = parseInt(ev.key, 10) - 1;
      const ch = (config.live || [])[idx];
      if (ch) selectChannel(ch, false, false);
    }
  });

  loadConfig();
})();
