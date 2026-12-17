(() => {
  'use strict';

  if (window.__brocodeGeminiFsLoaded) return;
  window.__brocodeGeminiFsLoaded = true;

  const CROP_SMALL = 0.062;    // Chromium title + address bar (~6.2% of remote height)
  const CROP_TABS_URL = 0.083; // Chrome tab strip + address bar (~8.3% of remote height)

  const DEFAULT_SETTINGS = {
    enabled: true,
    scaleMode: 'cover',     // 'cover' (no bars, no distortion) | 'fit' (bars allowed)
    showFsBar: true,        // Show floating control bar in fullscreen
    cropSmall: true,        // Toggle 3: Crop small bar (6.2%) — ON by default
    cropTabsUrl: false,     // Toggle 4: Crop tabs + URL (8.3%) — OFF by default
    hideTakeControl: true,  // Toggle 5: Hide "Take control" button — ON by default
    hideArrows: true,       // Toggle 6: Hide < > arrow buttons — ON by default
    buttonPos: null
  };

  const FS_BAR_TOGGLES = [
    { key: 'cover', label: 'Cover' },
    { key: 'fit', label: 'Fit' },
    { key: 'cropSmall', label: 'Crop small bar' },
    { key: 'cropTabsUrl', label: 'Crop tabs + URL' },
    { key: 'hideTakeControl', label: 'Hide "Take control"' },
    { key: 'hideArrows', label: 'Hide < > arrows' }
  ];

  let settings = { ...DEFAULT_SETTINGS };
  let activeContainer = null;
  let observedMedia = null;
  let mediaResizeObserver = null;
  let rafScheduled = false;
  let isDragging = false;
  let dragMoved = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let btnStartLeft = 0;
  let btnStartTop = 0;

  // Inject self-contained stylesheet so content.js works completely standalone or alongside content.css
  function ensureBaseStyle() {
    const styleId = 'brocode-gemini-fs-style';
    if (document.getElementById(styleId)) return;
    const style = document.createElement('style');
    style.id = styleId;
    style.textContent = `
      [data-brocode-fs-target="true"]:fullscreen {
        width: 100vw !important;
        height: 100vh !important;
        max-width: none !important;
        max-height: none !important;
        margin: 0 !important;
        padding: 0 !important;
        border: 0 !important;
        border-radius: 0 !important;
        background: #000000 !important;
        overflow: hidden !important;
        display: block !important;
      }
      [data-brocode-fs-target="true"].brocode-pseudo-fullscreen {
        position: fixed !important;
        inset: 0 !important;
        width: 100vw !important;
        height: 100vh !important;
        max-width: none !important;
        max-height: none !important;
        margin: 0 !important;
        padding: 0 !important;
        border: 0 !important;
        border-radius: 0 !important;
        z-index: 2147483645 !important;
        background: #000000 !important;
        overflow: hidden !important;
        display: block !important;
      }
      [data-brocode-fs-target="true"]:fullscreen vnc-viewer,
      [data-brocode-fs-target="true"].brocode-pseudo-fullscreen vnc-viewer {
        width: 100vw !important;
        height: 100vh !important;
        max-width: none !important;
        max-height: none !important;
        overflow: hidden !important;
        display: block !important;
      }
      [data-brocode-fs-target="true"]:fullscreen vnc-viewer canvas,
      [data-brocode-fs-target="true"]:fullscreen vnc-viewer video,
      [data-brocode-fs-target="true"]:fullscreen vnc-viewer img,
      [data-brocode-fs-target="true"]:fullscreen iframe,
      [data-brocode-fs-target="true"].brocode-pseudo-fullscreen vnc-viewer canvas,
      [data-brocode-fs-target="true"].brocode-pseudo-fullscreen vnc-viewer video,
      [data-brocode-fs-target="true"].brocode-pseudo-fullscreen vnc-viewer img,
      [data-brocode-fs-target="true"].brocode-pseudo-fullscreen iframe {
        width: var(--fs-w, 100vw) !important;
        height: var(--fs-h, 100vh) !important;
        left: var(--fs-l, 0px) !important;
        top: var(--fs-t, 0px) !important;
        clip-path: var(--fs-clip, none) !important;
        max-width: none !important;
        max-height: none !important;
        object-fit: contain !important;
        position: fixed !important;
        transform: none !important;
      }
      [data-brocode-fs-target="true"][data-brocode-hide-arrows="true"]:fullscreen .navigation-button,
      [data-brocode-fs-target="true"][data-brocode-hide-arrows="true"]:fullscreen [data-test-id$="screenshot-button"],
      [data-brocode-fs-target="true"][data-brocode-hide-arrows="true"]:fullscreen [data-testid$="screenshot-button"],
      [data-brocode-fs-target="true"][data-brocode-hide-arrows="true"]:fullscreen [class*="screenshot-button"],
      [data-brocode-fs-target="true"][data-brocode-hide-arrows="true"].brocode-pseudo-fullscreen .navigation-button,
      [data-brocode-fs-target="true"][data-brocode-hide-arrows="true"].brocode-pseudo-fullscreen [data-test-id$="screenshot-button"],
      [data-brocode-fs-target="true"][data-brocode-hide-arrows="true"].brocode-pseudo-fullscreen [data-testid$="screenshot-button"],
      [data-brocode-fs-target="true"][data-brocode-hide-arrows="true"].brocode-pseudo-fullscreen [class*="screenshot-button"] {
        display: none !important;
      }
      [data-brocode-fs-target="true"] .fs-bar {
        display: none;
      }
      [data-brocode-fs-target="true"][data-brocode-fs-bar="true"]:fullscreen .fs-bar,
      [data-brocode-fs-target="true"][data-brocode-fs-bar="true"].brocode-pseudo-fullscreen .fs-bar {
        display: flex !important;
        flex-wrap: wrap !important;
        justify-content: center !important;
        align-items: center !important;
        gap: 6px !important;
        position: fixed !important;
        top: 8px !important;
        left: 50% !important;
        transform: translateX(-50%) !important;
        z-index: 2147483647 !important;
        opacity: 0.3 !important;
        transition: opacity 0.2s ease !important;
        pointer-events: auto !important;
        max-width: calc(100vw - 24px) !important;
      }
      [data-brocode-fs-target="true"][data-brocode-fs-bar="true"]:fullscreen .fs-bar:hover,
      [data-brocode-fs-target="true"][data-brocode-fs-bar="true"].brocode-pseudo-fullscreen .fs-bar:hover {
        opacity: 1 !important;
      }
      [data-brocode-fs-target="true"] .fs-bar button {
        padding: 6px 11px !important;
        font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif !important;
        font-size: 12.5px !important;
        font-weight: 600 !important;
        line-height: 1.2 !important;
        background: rgba(24, 24, 27, 0.92) !important;
        color: #e4e4e7 !important;
        border: 1px solid #52525b !important;
        border-radius: 6px !important;
        cursor: pointer !important;
        white-space: nowrap !important;
      }
      [data-brocode-fs-target="true"] .fs-bar button.on {
        background: #0a0 !important;
        border-color: #0a0 !important;
        color: #ffffff !important;
      }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  // Create Shadow DOM host for the green floating FULLSCREEN button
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
    .fs-btn {
      position: fixed;
      top: 10px;
      left: 50%;
      z-index: 2147483647;
      display: none;
      align-items: center;
      gap: 8px;
      padding: 10px 16px;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 14px;
      font-weight: 700;
      letter-spacing: 0.01em;
      color: #ffffff;
      background: #0a0;
      border: 1px solid #22c55e;
      border-radius: 8px;
      box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.45);
      cursor: grab;
      user-select: none;
      touch-action: none;
      pointer-events: auto;
      transition: background-color 150ms ease, border-color 150ms ease;
    }
    .fs-btn:hover {
      background: #16a34a;
      border-color: #4ade80;
    }
    .fs-btn.dragging {
      cursor: grabbing;
      opacity: 0.92;
      transition: none;
    }
    .fs-btn.active {
      background: #065f46;
      border-color: #34d399;
    }
    .grip {
      display: inline-flex;
      align-items: center;
      color: rgba(255, 255, 255, 0.75);
      flex-shrink: 0;
    }
    .icon {
      display: inline-flex;
      align-items: center;
      color: #ffffff;
      flex-shrink: 0;
    }
    .label {
      white-space: nowrap;
      line-height: 1;
    }
  `;

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'fs-btn';
  btn.title = 'Click to toggle fullscreen · Drag to move · Developed by Saranaeswar S';
  btn.setAttribute('aria-label', 'Toggle Gemini Remote Browser Fullscreen');
  btn.innerHTML = `
    <span class="grip" aria-hidden="true">
      <svg width="10" height="14" viewBox="0 0 10 14" fill="currentColor">
        <circle cx="2.5" cy="2.5" r="1.2"/><circle cx="7.5" cy="2.5" r="1.2"/>
        <circle cx="2.5" cy="7" r="1.2"/><circle cx="7.5" cy="7" r="1.2"/>
        <circle cx="2.5" cy="11.5" r="1.2"/><circle cx="7.5" cy="11.5" r="1.2"/>
      </svg>
    </span>
    <span class="icon" aria-hidden="true">
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/>
      </svg>
    </span>
    <span class="label">FULLSCREEN</span>
  `;

  shadow.appendChild(shadowStyle);
  shadow.appendChild(btn);

  function mountHost() {
    ensureBaseStyle();
    const root = document.body || document.documentElement;
    if (root && !host.isConnected) {
      root.appendChild(host);
    }
  }

  function isElementVisible(el) {
    if (!el || !el.isConnected) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 40 && rect.height > 40;
  }

  // Resilient multi-selector discovery for Gemini's remote browser container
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
        // Ignore :has() if unsupported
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

  // Uniform scaling (same factor on X and Y) + uniform top crop calculation with zero distortion
  function computeUniformLayout(container) {
    const vw = window.innerWidth || document.documentElement.clientWidth || 1280;
    const vh = window.innerHeight || document.documentElement.clientHeight || 720;
    const media = findRemoteMedia(container);
    observeMediaDimensions(media);

    const { width: srcW, height: srcH } = getRealMediaSize(media);

    const crop = settings.cropTabsUrl
      ? CROP_TABS_URL
      : settings.cropSmall
        ? CROP_SMALL
        : 0;

    const visibleFrac = Math.max(0.1, 1 - crop);
    const scaleX = vw / srcW;
    const scaleY = vh / (srcH * visibleFrac);
    const scale = settings.scaleMode === 'fit'
      ? Math.min(scaleX, scaleY)
      : Math.max(scaleX, scaleY);

    const renderedW = srcW * scale;
    const renderedH = srcH * scale;
    const visibleH = renderedH * visibleFrac;
    const cropPx = renderedH * crop;

    const left = (vw - renderedW) / 2;
    const top = (vh - visibleH) / 2 - cropPx;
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

  function isToggleOn(key) {
    if (key === 'cover') return settings.scaleMode !== 'fit';
    if (key === 'fit') return settings.scaleMode === 'fit';
    return Boolean(settings[key]);
  }

  function patchSettings(partial) {
    settings = { ...settings, ...partial };
    if (activeContainer) {
      applyTargetAttributes(activeContainer);
      handleOverlays(isCurrentlyFullscreen());
    }
    try {
      chrome.storage.local.set(partial);
    } catch {
      // Ignore storage write failure
    }
  }

  function ensureFsBar(container) {
    if (!container) return null;
    let bar = container.querySelector(':scope > .fs-bar');

    if (!settings.enabled || !settings.showFsBar) {
      if (bar) bar.remove();
      return null;
    }

    if (!bar) {
      bar = document.createElement('div');
      bar.className = 'fs-bar';
      bar.setAttribute('role', 'toolbar');
      bar.setAttribute('aria-label', 'Fullscreen controls');

      FS_BAR_TOGGLES.forEach(({ key, label }) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.k = key;
        button.dataset.label = label;

        button.addEventListener('pointerdown', (e) => e.stopPropagation());
        button.addEventListener('mousedown', (e) => e.stopPropagation());
        button.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();

          if (key === 'cover') {
            patchSettings({ scaleMode: 'cover' });
          } else if (key === 'fit') {
            patchSettings({ scaleMode: 'fit' });
          } else if (key === 'cropSmall') {
            patchSettings({ cropSmall: !settings.cropSmall });
          } else if (key === 'cropTabsUrl') {
            patchSettings({ cropTabsUrl: !settings.cropTabsUrl });
          } else if (key === 'hideTakeControl') {
            patchSettings({ hideTakeControl: !settings.hideTakeControl });
          } else if (key === 'hideArrows') {
            patchSettings({ hideArrows: !settings.hideArrows });
          }
        });

        bar.appendChild(button);
      });

      container.appendChild(bar);
    }

    syncFsBarButtons(bar);
    return bar;
  }

  function syncFsBarButtons(bar) {
    if (!bar) return;
    bar.querySelectorAll('button').forEach((button) => {
      const k = button.dataset.k;
      const label = button.dataset.label || '';
      const active = isToggleOn(k);
      const text = `${label}: ${active ? 'ON' : 'OFF'}`;

      if (button.textContent !== text) {
        button.textContent = text;
      }
      if (button.classList.contains('on') !== active) {
        button.classList.toggle('on', active);
      }
      const ariaState = String(active);
      if (button.getAttribute('aria-pressed') !== ariaState) {
        button.setAttribute('aria-pressed', ariaState);
      }
    });
  }

  // Inject uniform scaling and arrow-hide rules inside vnc-viewer's open shadowRoot when used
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
      activeContainer.removeAttribute('data-brocode-fs-bar');
      activeContainer.removeAttribute('data-brocode-hide-arrows');
      activeContainer.classList.remove('brocode-pseudo-fullscreen');
      const oldBar = activeContainer.querySelector(':scope > .fs-bar');
      if (oldBar) oldBar.remove();
    }

    activeContainer = container;
    if (!container) {
      observeMediaDimensions(null);
      return;
    }

    setAttrIfChanged(container, 'data-brocode-fs-target', 'true');
    setAttrIfChanged(container, 'data-brocode-fs-bar', settings.showFsBar ? 'true' : 'false');
    setAttrIfChanged(container, 'data-brocode-hide-arrows', settings.hideArrows ? 'true' : 'false');

    const layout = applyMetricsToContainer(container);
    ensureFsBar(container);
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
    const rect = btn.getBoundingClientRect();
    const width = rect.width || 156;
    const height = rect.height || 40;
    const margin = 8;
    const maxLeft = Math.max(margin, window.innerWidth - width - margin);
    const maxTop = Math.max(margin, window.innerHeight - height - margin);
    return {
      left: Math.min(Math.max(margin, left), maxLeft),
      top: Math.min(Math.max(margin, top), maxTop)
    };
  }

  function applyButtonPosition() {
    if (btn.style.display === 'none') return;

    if (settings.buttonPos && typeof settings.buttonPos.left === 'number' && typeof settings.buttonPos.top === 'number') {
      const clamped = clampPosition(settings.buttonPos.left, settings.buttonPos.top);
      btn.style.left = `${clamped.left}px`;
      btn.style.top = `${clamped.top}px`;
      btn.style.transform = 'none';
    } else {
      const rect = btn.getBoundingClientRect();
      const width = rect.width || 156;
      const defaultLeft = Math.max(8, (window.innerWidth - width) / 2);
      btn.style.left = `${defaultLeft}px`;
      btn.style.top = '10px';
      btn.style.transform = 'none';
    }
  }

  // Hide "Take control" and round < > screenshot arrow buttons only while in fullscreen, restore on exit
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
      if (el.closest('.fs-bar') || el.classList.contains('fs-bar')) return;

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

    const container = findRemoteBrowserContainer();
    applyTargetAttributes(container);

    const shouldShow = Boolean(settings.enabled && container);
    const fsActive = isCurrentlyFullscreen();

    handleOverlays(fsActive);

    const hideInNativeFs = document.fullscreenElement === container && Boolean(container);

    if (!shouldShow || hideInNativeFs) {
      btn.style.display = 'none';
      return;
    }

    btn.style.display = 'inline-flex';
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

  // Pointer-based dragging with click vs drag discrimination
  btn.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    isDragging = true;
    dragMoved = false;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    const rect = btn.getBoundingClientRect();
    btnStartLeft = rect.left;
    btnStartTop = rect.top;
    btn.classList.add('dragging');
    try {
      btn.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unavailable
    }
  });

  btn.addEventListener('pointermove', (e) => {
    if (!isDragging) return;
    const dx = e.clientX - dragStartX;
    const dy = e.clientY - dragStartY;
    if (!dragMoved && Math.hypot(dx, dy) > 5) {
      dragMoved = true;
    }
    if (!dragMoved) return;

    const next = clampPosition(btnStartLeft + dx, btnStartTop + dy);
    btn.style.left = `${next.left}px`;
    btn.style.top = `${next.top}px`;
  });

  function finishDrag(e) {
    if (!isDragging) return;
    isDragging = false;
    btn.classList.remove('dragging');
    try {
      if (btn.hasPointerCapture(e.pointerId)) {
        btn.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }

    if (dragMoved) {
      const rect = btn.getBoundingClientRect();
      const clamped = clampPosition(rect.left, rect.top);
      settings.buttonPos = { left: Math.round(clamped.left), top: Math.round(clamped.top) };
      chrome.storage.local.set({ buttonPos: settings.buttonPos });
    } else {
      toggleFullscreen();
    }
  }

  btn.addEventListener('pointerup', finishDrag);
  btn.addEventListener('pointercancel', finishDrag);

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
    if (btn.style.display !== 'none') {
      applyButtonPosition();
    }
  });

  const observer = new MutationObserver(() => {
    scheduleUpdate();
  });

  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['class', 'style', 'hidden', 'aria-hidden', 'width', 'height', 'src']
  });

  // Load persisted settings from chrome.storage.local
  chrome.storage.local.get(DEFAULT_SETTINGS, (items) => {
    settings = {
      enabled: typeof items.enabled === 'boolean' ? items.enabled : true,
      scaleMode: items.scaleMode === 'fit' ? 'fit' : 'cover',
      showFsBar: typeof items.showFsBar === 'boolean' ? items.showFsBar : true,
      cropSmall: typeof items.cropSmall === 'boolean' ? items.cropSmall : true,
      cropTabsUrl: typeof items.cropTabsUrl === 'boolean' ? items.cropTabsUrl : false,
      hideTakeControl: typeof items.hideTakeControl === 'boolean' ? items.hideTakeControl : true,
      hideArrows: typeof items.hideArrows === 'boolean' ? items.hideArrows : true,
      buttonPos: items.buttonPos ?? null
    };
    scheduleUpdate();
  });

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local') return;
    if (changes.enabled) {
      settings.enabled = Boolean(changes.enabled.newValue);
      if (!settings.enabled && isCurrentlyFullscreen()) {
        exitFullscreen();
      }
    }
    if (changes.scaleMode) {
      settings.scaleMode = changes.scaleMode.newValue === 'fit' ? 'fit' : 'cover';
    }
    if (changes.showFsBar) {
      settings.showFsBar = Boolean(changes.showFsBar.newValue);
    }
    if (changes.cropSmall) {
      settings.cropSmall = Boolean(changes.cropSmall.newValue);
    }
    if (changes.cropTabsUrl) {
      settings.cropTabsUrl = Boolean(changes.cropTabsUrl.newValue);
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
      chrome.storage.local.set({ buttonPos: null }, () => {
        scheduleUpdate();
        sendResponse({ ok: true });
      });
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
