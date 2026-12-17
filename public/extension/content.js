(() => {
  'use strict';

  if (window.__brocodeGeminiFsLoaded) return;
  window.__brocodeGeminiFsLoaded = true;

  // Top crop percentages of the remote browser's screen height
  const URL_BAR_CROP = 0.062;   // Chromium title + address bar (~6.2%)
  const TABS_URL_CROP = 0.083;  // Chrome tab strip + address/search bar (~8.3%)

  const DEFAULT_SETTINGS = {
    enabled: true,
    aspectMode: 'stretch', // 'stretch' (cover, no bars, uniform scale) | 'contain' (fit, bars allowed)
    cropTabsUrl: true,     // "Crop tabs+URL(Browser)" — ON automatically by default
    cropUrlBar: true,      // "Crop Top URL & Title Bar" — ON automatically by default
    hideTakeControl: true, // Hide "Take control" in fullscreen — ON by default
    hideArrows: true,      // Hide < > arrows in fullscreen — ON by default
    buttonPos: null
  };

  let settings = { ...DEFAULT_SETTINGS };
  let activeContainer = null;
  let observedMedia = null;
  let mediaResizeObserver = null;
  let rafScheduled = false;
  let isDragging = false;
  let dragMoved = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let dockStartLeft = 0;
  let dockStartTop = 0;

  // Create Shadow DOM host for the floating Gemini control dock
  const host = document.createElement('div');
  host.id = 'brocode-gemini-fs-host';
  host.style.cssText =
    'position:fixed;top:0;left:0;width:0;height:0;z-index:2147483647;pointer-events:none;';

  const shadow = host.attachShadow({ mode: 'open' });

  const shadowStyle = document.createElement('style');
  shadowStyle.textContent = `
    :host {
      all: initial;
    }
    .fs-dock {
      position: fixed;
      top: 12px;
      left: 50%;
      z-index: 2147483647;
      display: none;
      align-items: center;
      gap: 6px;
      padding: 4px;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: rgba(15, 23, 42, 0.94);
      border: 1px solid rgba(51, 65, 85, 0.95);
      border-radius: 12px;
      box-shadow: 0 12px 28px -5px rgba(0, 0, 0, 0.5), 0 0 0 1px rgba(255, 255, 255, 0.06);
      user-select: none;
      touch-action: none;
      pointer-events: auto;
    }
    .fs-dock.dragging {
      opacity: 0.92;
      cursor: grabbing;
    }
    .drag-handle {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 6px 5px;
      color: #94a3b8;
      cursor: grab;
      border-radius: 7px;
      flex-shrink: 0;
    }
    .drag-handle:hover {
      background: rgba(255, 255, 255, 0.06);
      color: #e2e8f0;
    }
    .fs-dock.dragging .drag-handle {
      cursor: grabbing;
    }
    .fs-btn,
    .crop-btn {
      appearance: none;
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 7px 12px;
      font-family: inherit;
      font-size: 12.5px;
      font-weight: 600;
      letter-spacing: 0.01em;
      border-radius: 8px;
      cursor: pointer;
      white-space: nowrap;
      line-height: 1.1;
      transition: background-color 150ms ease, border-color 150ms ease, color 150ms ease;
    }
    .fs-btn {
      color: #ffffff;
      background: #1e293b;
      border: 1px solid rgba(16, 185, 129, 0.55);
    }
    .fs-btn:hover {
      background: #334155;
      border-color: #10b981;
    }
    .fs-btn.active {
      background: #065f46;
      border-color: #34d399;
    }
    .fs-btn .icon {
      display: inline-flex;
      align-items: center;
      color: #10b981;
      flex-shrink: 0;
    }
    .fs-btn.active .icon {
      color: #ffffff;
    }
    .crop-btn {
      background: #1e293b;
      color: #cbd5e1;
      border: 1px solid #334155;
    }
    .crop-btn:hover {
      background: #334155;
      color: #ffffff;
    }
    .crop-btn.on {
      background: #10b981;
      border-color: #34d399;
      color: #052e16;
    }
    .crop-btn.on:hover {
      background: #34d399;
      color: #052e16;
    }
  `;

  const dock = document.createElement('div');
  dock.className = 'fs-dock';
  dock.title = 'Drag grip to move · Click buttons to toggle · Developed by Saranaeswar S';

  const dragHandle = document.createElement('span');
  dragHandle.className = 'drag-handle';
  dragHandle.setAttribute('aria-hidden', 'true');
  dragHandle.title = 'Drag to reposition controls';
  dragHandle.innerHTML = `
    <svg width="10" height="14" viewBox="0 0 10 14" fill="currentColor">
      <circle cx="2.5" cy="2.5" r="1.2"/><circle cx="7.5" cy="2.5" r="1.2"/>
      <circle cx="2.5" cy="7" r="1.2"/><circle cx="7.5" cy="7" r="1.2"/>
      <circle cx="2.5" cy="11.5" r="1.2"/><circle cx="7.5" cy="11.5" r="1.2"/>
    </svg>
  `;

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'fs-btn';
  btn.title = 'Click to toggle fullscreen · Drag handle to move · Developed by Saranaeswar S';
  btn.setAttribute('aria-label', 'Toggle Gemini Remote Browser Fullscreen');
  btn.innerHTML = `
    <span class="icon" aria-hidden="true">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/>
      </svg>
    </span>
    <span class="label">FULLSCREEN</span>
  `;

  const cropTabsDockBtn = document.createElement('button');
  cropTabsDockBtn.type = 'button';
  cropTabsDockBtn.className = 'crop-btn on';
  cropTabsDockBtn.title = 'Hide Chrome tabs + URL bar (~8.3% top crop, uniform unstretched scale). Click to toggle ON/OFF.';
  cropTabsDockBtn.setAttribute('aria-label', 'Crop tabs+URL(Browser)');
  cropTabsDockBtn.setAttribute('aria-pressed', 'true');
  cropTabsDockBtn.textContent = 'Crop tabs+URL(Browser): ON';

  dock.appendChild(dragHandle);
  dock.appendChild(btn);
  dock.appendChild(cropTabsDockBtn);

  shadow.appendChild(shadowStyle);
  shadow.appendChild(dock);

  // In-fullscreen toolbar injected inside activeContainer so it remains visible inside native :fullscreen
  const fsToolbar = document.createElement('div');
  fsToolbar.className = 'brocode-fs-toolbar';
  fsToolbar.setAttribute('data-brocode-toolbar', 'true');

  const fsCropTabsBtn = document.createElement('button');
  fsCropTabsBtn.type = 'button';
  fsCropTabsBtn.className = 'brocode-fs-toolbar-btn is-on';
  fsCropTabsBtn.title = 'Hide Chrome tabs + URL bar (~8.3% top crop, uniform unstretched scale). Click to toggle ON/OFF.';
  fsCropTabsBtn.textContent = 'Crop tabs+URL(Browser): ON';

  const fsExitBtn = document.createElement('button');
  fsExitBtn.type = 'button';
  fsExitBtn.className = 'brocode-fs-toolbar-btn is-exit';
  fsExitBtn.title = 'Exit Fullscreen (Esc or Alt+Shift+F)';
  fsExitBtn.textContent = 'Exit Fullscreen';

  fsToolbar.appendChild(fsCropTabsBtn);
  fsToolbar.appendChild(fsExitBtn);

  function stopVncPropagation(e) {
    e.stopPropagation();
  }

  ['pointerdown', 'pointerup', 'mousedown', 'mouseup'].forEach((evt) => {
    fsToolbar.addEventListener(evt, stopVncPropagation);
  });

  fsCropTabsBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    toggleCropTabsUrl();
  });

  fsExitBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    exitFullscreen();
  });

  function toggleCropTabsUrl() {
    settings.cropTabsUrl = !settings.cropTabsUrl;
    if (chrome && chrome.storage && chrome.storage.sync) {
      chrome.storage.sync.set({ cropTabsUrl: settings.cropTabsUrl });
    }
    syncCropButtonLabels();
    if (activeContainer) {
      const layout = applyMetricsToContainer(activeContainer);
      syncVncShadowStyles(activeContainer, layout);
    }
    scheduleUpdate();
  }

  function syncCropButtonLabels() {
    const isOn = Boolean(settings.cropTabsUrl);
    const label = `Crop tabs+URL(Browser): ${isOn ? 'ON' : 'OFF'}`;

    if (cropTabsDockBtn.textContent !== label) {
      cropTabsDockBtn.textContent = label;
    }
    cropTabsDockBtn.classList.toggle('on', isOn);
    cropTabsDockBtn.setAttribute('aria-pressed', String(isOn));

    if (fsCropTabsBtn.textContent !== label) {
      fsCropTabsBtn.textContent = label;
    }
    fsCropTabsBtn.classList.toggle('is-on', isOn);
    fsCropTabsBtn.setAttribute('aria-pressed', String(isOn));
  }

  function mountHost() {
    const root = document.body || document.documentElement;
    if (root && !host.isConnected) {
      root.appendChild(host);
    }
  }

  function ensureFullscreenToolbar(container) {
    if (!container || !settings.enabled) {
      if (fsToolbar.isConnected) fsToolbar.remove();
      return;
    }
    if (fsToolbar.parentElement !== container) {
      container.appendChild(fsToolbar);
    }
  }

  function isElementVisible(el) {
    if (!el || !el.isConnected) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 40 && rect.height > 40;
  }

  // Resilient multi-selector discovery in case Gemini updates its DOM structure
  function findRemoteBrowserContainer() {
    const selectorCandidates = [
      '.iframe-container:has(vnc-viewer)',
      '.iframe-container',
      '[class*="iframe-container"]:has(vnc-viewer)',
      '[class*="iframe-container"]',
      '[data-test-id*="remote-browser"]',
      '[data-testid*="remote-browser"]',
      '[class*="remote-browser"]',
      '[class*="vnc-container"]',
      '[class*="browser-viewer"]'
    ];

    for (const selector of selectorCandidates) {
      try {
        const matches = document.querySelectorAll(selector);
        for (const el of matches) {
          if (isElementVisible(el)) return el;
        }
      } catch {
        // Ignore :has() if an older Chromium build lacks support
      }
    }

    const vnc = document.querySelector('vnc-viewer');
    if (vnc && isElementVisible(vnc)) {
      return (
        vnc.closest('.iframe-container, [class*="container"], [class*="wrapper"], [class*="viewer"], [class*="browser"]') ||
        vnc.parentElement ||
        vnc
      );
    }

    const remoteIframe = document.querySelector(
      'iframe[src*="vnc" i], iframe[title*="remote" i], iframe[title*="browser" i], iframe[aria-label*="remote" i]'
    );
    if (remoteIframe && isElementVisible(remoteIframe)) {
      return remoteIframe.parentElement || remoteIframe;
    }

    return null;
  }

  function findRemoteMedia(container) {
    if (!container) return null;
    const candidates = container.querySelectorAll(
      'vnc-viewer canvas, vnc-viewer video, vnc-viewer img, canvas, video, img'
    );
    for (const el of candidates) {
      if (el.isConnected) return el;
    }

    const vnc = container.matches('vnc-viewer') ? container : container.querySelector('vnc-viewer');
    if (vnc && vnc.shadowRoot) {
      const shadowMedia = vnc.shadowRoot.querySelector('canvas, video, img');
      if (shadowMedia) return shadowMedia;
    }
    return null;
  }

  function observeMediaDimensions(media) {
    if (observedMedia === media) return;
    if (mediaResizeObserver) {
      mediaResizeObserver.disconnect();
    }
    observedMedia = media;
    if (!media) return;

    const tag = media.tagName ? media.tagName.toLowerCase() : '';
    if (tag === 'video') {
      media.addEventListener('loadedmetadata', scheduleUpdate, { once: true });
    } else if (tag === 'img') {
      media.addEventListener('load', scheduleUpdate, { once: true });
    }

    if (typeof ResizeObserver === 'function') {
      if (!mediaResizeObserver) {
        mediaResizeObserver = new ResizeObserver(() => scheduleUpdate());
      }
      mediaResizeObserver.observe(media);
    }
  }

  function getRealMediaSize(media) {
    const fallbackW = window.innerWidth || document.documentElement.clientWidth || 1280;
    const fallbackH = window.innerHeight || document.documentElement.clientHeight || 720;
    if (!media) return { width: fallbackW, height: fallbackH };

    const tag = media.tagName ? media.tagName.toLowerCase() : '';
    let w = 0;
    let h = 0;

    if (tag === 'canvas') {
      w = media.width;
      h = media.height;
    } else if (tag === 'video') {
      w = media.videoWidth;
      h = media.videoHeight;
    } else if (tag === 'img') {
      w = media.naturalWidth;
      h = media.naturalHeight;
    }

    if (!w || !h) {
      const rect = media.getBoundingClientRect();
      w = media.clientWidth || Math.round(rect.width);
      h = media.clientHeight || Math.round(rect.height);
    }

    if (!w || !h) {
      return { width: fallbackW, height: fallbackH };
    }

    return { width: w, height: h };
  }

  // Scale width and height by the exact same factor so text is never stretched,
  // and shift upward so cropped top Chrome tabs/URL bar sit cleanly off-screen.
  function computeUniformLayout(container) {
    const vw = window.innerWidth || document.documentElement.clientWidth || 1280;
    const vh = window.innerHeight || document.documentElement.clientHeight || 720;
    const media = findRemoteMedia(container);
    observeMediaDimensions(media);

    const { width: srcW, height: srcH } = getRealMediaSize(media);

    const crop = settings.cropTabsUrl
      ? TABS_URL_CROP
      : settings.cropUrlBar
        ? URL_BAR_CROP
        : 0;

    const visibleFrac = Math.max(0.1, 1 - crop);
    const scaleX = vw / srcW;
    const scaleY = vh / (srcH * visibleFrac);
    const scale = settings.aspectMode === 'contain'
      ? Math.min(scaleX, scaleY)
      : Math.max(scaleX, scaleY);

    const renderedW = srcW * scale;
    const renderedH = srcH * scale;
    const visibleH = renderedH * visibleFrac;
    const cropPx = renderedH * crop;

    const left = (vw - renderedW) / 2;
    const top = visibleH >= vh
      ? -cropPx
      : (vh - visibleH) / 2 - cropPx;
    const clipPath = crop > 0 ? `inset(${(crop * 100).toFixed(4)}% 0 0 0)` : 'none';

    return {
      widthCss: `${renderedW.toFixed(2)}px`,
      heightCss: `${renderedH.toFixed(2)}px`,
      leftCss: `${left.toFixed(2)}px`,
      topCss: `${top.toFixed(2)}px`,
      clipCss: clipPath
    };
  }

  function setCssVarIfChanged(el, name, value) {
    if (el.style.getPropertyValue(name) !== value) {
      el.style.setProperty(name, value);
    }
  }

  function applyMetricsToContainer(container) {
    if (!container) return null;
    const layout = computeUniformLayout(container);
    setCssVarIfChanged(container, '--fs-w', layout.widthCss);
    setCssVarIfChanged(container, '--fs-h', layout.heightCss);
    setCssVarIfChanged(container, '--fs-l', layout.leftCss);
    setCssVarIfChanged(container, '--fs-t', layout.topCss);
    setCssVarIfChanged(container, '--fs-clip', layout.clipCss);
    return layout;
  }

  // Inject scaling and overlay rules inside vnc-viewer's open shadowRoot if Gemini uses Shadow DOM
  function syncVncShadowStyles(container, precomputedLayout) {
    if (!container) return;
    const vnc = container.matches('vnc-viewer') ? container : container.querySelector('vnc-viewer');
    if (!vnc || !vnc.shadowRoot) return;

    let styleEl = vnc.shadowRoot.getElementById('brocode-vnc-shadow-style');
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'brocode-vnc-shadow-style';
      vnc.shadowRoot.appendChild(styleEl);
    }

    const isFs =
      document.fullscreenElement === container ||
      container.classList.contains('brocode-pseudo-fullscreen');

    const layout = precomputedLayout || computeUniformLayout(container);

    const hideArrowsRule = settings.hideArrows
      ? `
        .navigation-button,
        [data-test-id$="screenshot-button"],
        [data-testid$="screenshot-button"],
        [class*="screenshot-button"] {
          display: none !important;
        }
      `
      : '';

    const nextCss = isFs
      ? `
        :host {
          width: 100vw !important;
          height: 100vh !important;
          max-width: none !important;
          max-height: none !important;
          overflow: hidden !important;
          display: block !important;
          transform: none !important;
        }
        canvas, video, img, iframe {
          width: ${layout.widthCss} !important;
          height: ${layout.heightCss} !important;
          left: ${layout.leftCss} !important;
          top: ${layout.topCss} !important;
          clip-path: ${layout.clipCss} !important;
          max-width: none !important;
          max-height: none !important;
          object-fit: contain !important;
          position: fixed !important;
          transform: none !important;
        }
        ${hideArrowsRule}
      `
      : '';

    if (styleEl.textContent !== nextCss) {
      styleEl.textContent = nextCss;
    }
  }

  function setAttrIfChanged(el, name, value) {
    if (el.getAttribute(name) !== value) {
      el.setAttribute(name, value);
    }
  }

  function applyTargetAttributes(container) {
    if (activeContainer && activeContainer !== container) {
      activeContainer.removeAttribute('data-brocode-fs-target');
      activeContainer.removeAttribute('data-brocode-hide-arrows');
      activeContainer.classList.remove('brocode-pseudo-fullscreen');
    }

    activeContainer = container;
    if (!container) {
      observeMediaDimensions(null);
      if (fsToolbar.isConnected) fsToolbar.remove();
      return;
    }

    setAttrIfChanged(container, 'data-brocode-fs-target', 'true');
    setAttrIfChanged(container, 'data-brocode-hide-arrows', settings.hideArrows ? 'true' : 'false');

    ensureFullscreenToolbar(container);
    const layout = applyMetricsToContainer(container);
    syncVncShadowStyles(container, layout);
  }

  function isCurrentlyFullscreen() {
    if (!activeContainer) return false;
    return (
      document.fullscreenElement === activeContainer ||
      activeContainer.classList.contains('brocode-pseudo-fullscreen')
    );
  }

  function clampPosition(left, top) {
    const rect = dock.getBoundingClientRect();
    const width = rect.width || 330;
    const height = rect.height || 42;
    const margin = 8;
    const maxLeft = Math.max(margin, window.innerWidth - width - margin);
    const maxTop = Math.max(margin, window.innerHeight - height - margin);
    return {
      left: Math.min(Math.max(margin, left), maxLeft),
      top: Math.min(Math.max(margin, top), maxTop)
    };
  }

  function applyButtonPosition() {
    if (dock.style.display === 'none') return;

    if (settings.buttonPos && typeof settings.buttonPos.left === 'number' && typeof settings.buttonPos.top === 'number') {
      const clamped = clampPosition(settings.buttonPos.left, settings.buttonPos.top);
      dock.style.left = `${clamped.left}px`;
      dock.style.top = `${clamped.top}px`;
      dock.style.transform = 'none';
    } else {
      const rect = dock.getBoundingClientRect();
      const width = rect.width || 330;
      const defaultLeft = Math.max(8, (window.innerWidth - width) / 2);
      dock.style.left = `${defaultLeft}px`;
      dock.style.top = '12px';
      dock.style.transform = 'none';
    }
  }

  // Hide "Take control" and round < > screenshot arrow buttons while in fullscreen, restore on exit
  function collectOverlayElements(root, out) {
    if (!root || typeof root.querySelectorAll !== 'function') return;
    root
      .querySelectorAll(
        'button, [role="button"], .navigation-button, [data-test-id$="screenshot-button"], [data-testid$="screenshot-button"], [class*="screenshot-button"]'
      )
      .forEach((el) => out.push(el));
    root.querySelectorAll('*').forEach((el) => {
      if (el.shadowRoot && el.id !== 'brocode-gemini-fs-host') {
        collectOverlayElements(el.shadowRoot, out);
      }
    });
  }

  function restoreElementDisplay(el) {
    if (el.getAttribute('data-brocode-hidden-control') !== 'true') return;
    const prev = el.dataset.brocodePrevDisplay ?? '';
    if (prev) {
      el.style.setProperty('display', prev);
    } else {
      el.style.removeProperty('display');
    }
    delete el.dataset.brocodePrevDisplay;
    el.removeAttribute('data-brocode-hidden-control');
  }

  function handleOverlays(isFs) {
    const list = [];
    collectOverlayElements(document, list);
    const candidates = Array.from(new Set(list));

    const activeFullscreen = Boolean(settings.enabled && isFs);

    candidates.forEach((el) => {
      if (el.closest && el.closest('.brocode-fs-toolbar')) return;

      const text = (el.textContent || '').trim();
      const aria = (el.getAttribute('aria-label') || '').trim();
      const title = (el.getAttribute('title') || '').trim();
      const testId = el.getAttribute('data-test-id') || el.getAttribute('data-testid') || '';
      const cls = typeof el.className === 'string' ? el.className : '';

      const isTakeControl =
        (text.length > 0 && text.length < 40 && /take control/i.test(text)) ||
        (aria.length > 0 && aria.length < 40 && /take control/i.test(aria)) ||
        (title.length > 0 && title.length < 40 && /take control/i.test(title));

      const isArrow =
        el.classList.contains('navigation-button') ||
        /screenshot-button/i.test(testId) ||
        /screenshot-button/i.test(cls);

      const shouldHideThis =
        activeFullscreen &&
        ((isTakeControl && settings.hideTakeControl) || (isArrow && settings.hideArrows));

      if (shouldHideThis) {
        if (el.getAttribute('data-brocode-hidden-control') !== 'true') {
          el.dataset.brocodePrevDisplay = el.style.display || '';
          el.setAttribute('data-brocode-hidden-control', 'true');
        }
        if (el.style.getPropertyValue('display') !== 'none') {
          el.style.setProperty('display', 'none', 'important');
        }
      } else {
        restoreElementDisplay(el);
      }
    });
  }

  function updateButtonUI() {
    mountHost();
    syncCropButtonLabels();

    const container = findRemoteBrowserContainer();
    applyTargetAttributes(container);

    const shouldShow = Boolean(settings.enabled && container);
    const fsActive = isCurrentlyFullscreen();

    handleOverlays(fsActive);

    const hideInNativeFs = document.fullscreenElement === container && Boolean(container);

    if (!shouldShow || hideInNativeFs) {
      dock.style.display = 'none';
      return;
    }

    dock.style.display = 'inline-flex';
    const labelEl = btn.querySelector('.label');
    if (fsActive) {
      btn.classList.add('active');
      if (labelEl) labelEl.textContent = 'EXIT FULLSCREEN';
    } else {
      btn.classList.remove('active');
      if (labelEl) labelEl.textContent = 'FULLSCREEN';
    }

    applyButtonPosition();
  }

  function scheduleUpdate() {
    if (rafScheduled) return;
    rafScheduled = true;
    requestAnimationFrame(() => {
      rafScheduled = false;
      updateButtonUI();
    });
  }

  async function enterFullscreen(container) {
    if (!container) return;
    applyTargetAttributes(container);

    try {
      if (typeof container.requestFullscreen === 'function') {
        await container.requestFullscreen();
        const layout = applyMetricsToContainer(container);
        syncVncShadowStyles(container, layout);
        updateButtonUI();
        return;
      }
    } catch {
      // Fallback if triggered via background command without direct user gesture
    }

    container.classList.add('brocode-pseudo-fullscreen');
    const layout = applyMetricsToContainer(container);
    syncVncShadowStyles(container, layout);
    updateButtonUI();
  }

  async function exitFullscreen() {
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        // Ignore
      }
    }
    if (activeContainer) {
      activeContainer.classList.remove('brocode-pseudo-fullscreen');
      syncVncShadowStyles(activeContainer);
    }
    updateButtonUI();
  }

  async function toggleFullscreen() {
    if (!settings.enabled) return;
    const container = findRemoteBrowserContainer();
    if (!container) return;

    applyTargetAttributes(container);

    if (isCurrentlyFullscreen()) {
      await exitFullscreen();
    } else {
      await enterFullscreen(container);
    }
  }

  cropTabsDockBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleCropTabsUrl();
  });

  // Pointer-based dragging on dock (grip or fullscreen button drag) with click vs drag discrimination
  let dragSourceAction = null;

  function startDockDrag(e, action) {
    if (e.button !== 0) return;
    isDragging = true;
    dragMoved = false;
    dragSourceAction = action;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    const rect = dock.getBoundingClientRect();
    dockStartLeft = rect.left;
    dockStartTop = rect.top;
    dock.classList.add('dragging');
    try {
      dock.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unavailable
    }
  }

  dragHandle.addEventListener('pointerdown', (e) => startDockDrag(e, null));
  btn.addEventListener('pointerdown', (e) => startDockDrag(e, 'fullscreen'));

  dock.addEventListener('pointermove', (e) => {
    if (!isDragging) return;
    const dx = e.clientX - dragStartX;
    const dy = e.clientY - dragStartY;
    if (!dragMoved && Math.hypot(dx, dy) > 5) {
      dragMoved = true;
    }
    if (!dragMoved) return;

    const next = clampPosition(dockStartLeft + dx, dockStartTop + dy);
    dock.style.left = `${next.left}px`;
    dock.style.top = `${next.top}px`;
    dock.style.transform = 'none';
  });

  function finishDrag(e) {
    if (!isDragging) return;
    isDragging = false;
    dock.classList.remove('dragging');
    try {
      if (dock.hasPointerCapture(e.pointerId)) {
        dock.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }

    if (dragMoved) {
      const rect = dock.getBoundingClientRect();
      const clamped = clampPosition(rect.left, rect.top);
      settings.buttonPos = { left: Math.round(clamped.left), top: Math.round(clamped.top) };
      if (chrome && chrome.storage && chrome.storage.sync) {
        chrome.storage.sync.set({ buttonPos: settings.buttonPos });
      }
    } else if (dragSourceAction === 'fullscreen') {
      toggleFullscreen();
    }
    dragSourceAction = null;
  }

  dock.addEventListener('pointerup', finishDrag);
  dock.addEventListener('pointercancel', finishDrag);

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && activeContainer && activeContainer.classList.contains('brocode-pseudo-fullscreen')) {
      exitFullscreen();
      return;
    }

    if (e.altKey && e.shiftKey && (e.key === 'F' || e.key === 'f' || e.code === 'KeyF')) {
      if (settings.enabled && findRemoteBrowserContainer()) {
        e.preventDefault();
        toggleFullscreen();
      }
    }
  });

  document.addEventListener('fullscreenchange', () => {
    if (activeContainer) {
      const layout = applyMetricsToContainer(activeContainer);
      syncVncShadowStyles(activeContainer, layout);
    }
    scheduleUpdate();
  });

  window.addEventListener('resize', () => {
    if (activeContainer) {
      const layout = applyMetricsToContainer(activeContainer);
      syncVncShadowStyles(activeContainer, layout);
    }
    if (dock.style.display !== 'none') {
      applyButtonPosition();
    }
  });

  // Replace setInterval with MutationObserver + ResizeObserver for zero-polling detection
  const observer = new MutationObserver((mutations) => {
    const hasRelevantMutation = mutations.some((m) => {
      const target = m.target;
      if (target instanceof Element && (target.closest('.brocode-fs-toolbar') || target.id === 'brocode-gemini-fs-host')) {
        return false;
      }
      return true;
    });
    if (hasRelevantMutation) {
      scheduleUpdate();
    }
  });

  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['class', 'style', 'hidden', 'aria-hidden', 'width', 'height', 'src']
  });

  // Load initial settings & subscribe to live changes from popup or page
  if (chrome && chrome.storage && chrome.storage.sync) {
    chrome.storage.sync.get(DEFAULT_SETTINGS, (items) => {
      if (chrome.runtime && chrome.runtime.lastError) {
        scheduleUpdate();
        return;
      }
      settings = {
        enabled: typeof items.enabled === 'boolean' ? items.enabled : true,
        aspectMode: items.aspectMode === 'contain' ? 'contain' : 'stretch',
        cropTabsUrl: typeof items.cropTabsUrl === 'boolean' ? items.cropTabsUrl : true,
        cropUrlBar: typeof items.cropUrlBar === 'boolean' ? items.cropUrlBar : true,
        hideTakeControl: typeof items.hideTakeControl === 'boolean' ? items.hideTakeControl : true,
        hideArrows: typeof items.hideArrows === 'boolean' ? items.hideArrows : true,
        buttonPos: items.buttonPos ?? null
      };
      scheduleUpdate();
    });

    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== 'sync') return;
      if (changes.enabled) {
        settings.enabled = Boolean(changes.enabled.newValue);
        if (!settings.enabled && isCurrentlyFullscreen()) {
          exitFullscreen();
        }
      }
      if (changes.aspectMode) {
        settings.aspectMode = changes.aspectMode.newValue === 'contain' ? 'contain' : 'stretch';
      }
      if (changes.cropTabsUrl) {
        settings.cropTabsUrl = Boolean(changes.cropTabsUrl.newValue);
      }
      if (changes.cropUrlBar) {
        settings.cropUrlBar = Boolean(changes.cropUrlBar.newValue);
      }
      if (changes.hideTakeControl) {
        settings.hideTakeControl = Boolean(changes.hideTakeControl.newValue);
      }
      if (changes.hideArrows) {
        settings.hideArrows = Boolean(changes.hideArrows.newValue);
      }
      if (changes.buttonPos) {
        settings.buttonPos = changes.buttonPos.newValue ?? null;
      }
      scheduleUpdate();
    });
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || !message.type) return;

    if (message.type === 'TOGGLE_FULLSCREEN') {
      toggleFullscreen().then(() => {
        sendResponse({ ok: true, isFullscreen: isCurrentlyFullscreen() });
      });
      return true;
    }

    if (message.type === 'RESET_POSITION') {
      settings.buttonPos = null;
      if (chrome && chrome.storage && chrome.storage.sync) {
        chrome.storage.sync.set({ buttonPos: null }, () => {
          scheduleUpdate();
          sendResponse({ ok: true });
        });
      } else {
        scheduleUpdate();
        sendResponse({ ok: true });
      }
      return true;
    }

    if (message.type === 'GET_STATE') {
      const container = findRemoteBrowserContainer();
      sendResponse({
        hasRemoteBrowser: Boolean(container),
        isFullscreen: isCurrentlyFullscreen()
      });
    }
  });

  scheduleUpdate();
})();
