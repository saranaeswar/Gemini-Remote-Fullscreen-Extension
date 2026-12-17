(() => {
  'use strict';

  if (window.__brocodeGeminiFsLoaded) return;
  window.__brocodeGeminiFsLoaded = true;

  // Share of the remote screen's height taken by the title bar + address bar (~67 / 1080px)
  const URL_BAR_CROP = 0.062;
  const URL_BAR_SCALE = 1 / (1 - URL_BAR_CROP);

  const DEFAULT_SETTINGS = {
    enabled: true,
    aspectMode: 'stretch', // 'stretch' | 'contain'
    hideTakeControl: true,
    hideArrows: true,
    cropUrlBar: true,
    buttonPos: null
  };

  let settings = { ...DEFAULT_SETTINGS };
  let activeContainer = null;
  let rafScheduled = false;
  let isDragging = false;
  let dragMoved = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let btnStartLeft = 0;
  let btnStartTop = 0;

  // Create Shadow DOM host for the floating button so Gemini CSS never interferes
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
      top: 12px;
      left: 50%;
      z-index: 2147483647;
      display: none;
      align-items: center;
      gap: 8px;
      padding: 10px 16px;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 13px;
      font-weight: 600;
      letter-spacing: 0.01em;
      color: #ffffff;
      background: #0f172a;
      border: 1px solid rgba(16, 185, 129, 0.55);
      border-radius: 10px;
      box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.45), 0 0 0 1px rgba(255, 255, 255, 0.06);
      cursor: grab;
      user-select: none;
      touch-action: none;
      pointer-events: auto;
      transition: background-color 150ms ease, border-color 150ms ease, box-shadow 150ms ease;
    }
    .fs-btn:hover {
      background: #1e293b;
      border-color: #10b981;
      box-shadow: 0 12px 28px -5px rgba(16, 185, 129, 0.25), 0 0 0 1px rgba(16, 185, 129, 0.35);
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
      color: #94a3b8;
      flex-shrink: 0;
    }
    .icon {
      display: inline-flex;
      align-items: center;
      color: #10b981;
      flex-shrink: 0;
    }
    .fs-btn.active .icon {
      color: #ffffff;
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

    // Fallback: locate <vnc-viewer> directly and walk up to its outer container
    const vnc = document.querySelector('vnc-viewer');
    if (vnc && isElementVisible(vnc)) {
      return (
        vnc.closest('.iframe-container, [class*="container"], [class*="wrapper"], [class*="viewer"], [class*="browser"]') ||
        vnc.parentElement ||
        vnc
      );
    }

    // Fallback: remote desktop or remote browser iframe
    const remoteIframe = document.querySelector(
      'iframe[src*="vnc" i], iframe[title*="remote" i], iframe[title*="browser" i], iframe[aria-label*="remote" i]'
    );
    if (remoteIframe && isElementVisible(remoteIframe)) {
      return remoteIframe.parentElement || remoteIframe;
    }

    return null;
  }

  // Inject scaling and overlay rules inside vnc-viewer's open shadowRoot if Gemini uses Shadow DOM
  function syncVncShadowStyles(container) {
    if (!container) return;
    const vnc = container.matches('vnc-viewer') ? container : container.querySelector('vnc-viewer');
    if (!vnc || !vnc.shadowRoot) return;

    let styleEl = vnc.shadowRoot.getElementById('brocode-vnc-shadow-style');
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'brocode-vnc-shadow-style';
      vnc.shadowRoot.appendChild(styleEl);
    }

    const fit = settings.aspectMode === 'contain' ? 'contain' : 'fill';
    const isFs =
      document.fullscreenElement === container ||
      container.classList.contains('brocode-pseudo-fullscreen');

    const heightExpr = settings.cropUrlBar
      ? `calc(100vh * ${URL_BAR_SCALE.toFixed(6)})`
      : '100vh';
    const topExpr = settings.cropUrlBar
      ? `calc(-100vh * ${(URL_BAR_SCALE - 1).toFixed(6)})`
      : '0';
    const objectPosRule =
      settings.cropUrlBar && settings.aspectMode === 'contain'
        ? 'object-position: center bottom !important;'
        : '';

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

    styleEl.textContent = isFs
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
          width: 100vw !important;
          height: ${heightExpr} !important;
          max-width: none !important;
          max-height: none !important;
          object-fit: ${fit} !important;
          ${objectPosRule}
          position: fixed !important;
          left: 0 !important;
          top: ${topExpr} !important;
          transform: none !important;
        }
        ${hideArrowsRule}
      `
      : '';
  }

  function applyTargetAttributes(container) {
    if (activeContainer && activeContainer !== container) {
      activeContainer.removeAttribute('data-brocode-fs-target');
      activeContainer.removeAttribute('data-brocode-aspect');
      activeContainer.removeAttribute('data-brocode-crop-url');
      activeContainer.removeAttribute('data-brocode-hide-arrows');
      activeContainer.classList.remove('brocode-pseudo-fullscreen');
    }

    activeContainer = container;
    if (!container) return;

    container.setAttribute('data-brocode-fs-target', 'true');
    container.setAttribute('data-brocode-aspect', settings.aspectMode === 'contain' ? 'contain' : 'stretch');
    container.setAttribute('data-brocode-crop-url', settings.cropUrlBar ? 'true' : 'false');
    container.setAttribute('data-brocode-hide-arrows', settings.hideArrows ? 'true' : 'false');
    syncVncShadowStyles(container);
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
      btn.style.top = '12px';
      btn.style.transform = 'none';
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
        el.style.setProperty('display', 'none', 'important');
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

    // Hide floating button during native fullscreen because native top-layer hides body nodes;
    // keep visible as "EXIT FULLSCREEN" during CSS pseudo-fullscreen fallback.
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
        syncVncShadowStyles(container);
        updateButtonUI();
        return;
      }
    } catch {
      // Fallback if triggered via background command without direct user gesture
    }

    container.classList.add('brocode-pseudo-fullscreen');
    syncVncShadowStyles(container);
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

    const clamped = clampPosition(btnStartLeft + dx, btnStartTop + dy);
    btn.style.left = `${clamped.left}px`;
    btn.style.top = `${clamped.top}px`;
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
      chrome.storage.sync.set({ buttonPos: settings.buttonPos });
    } else {
      toggleFullscreen();
    }
  }

  btn.addEventListener('pointerup', finishDrag);
  btn.addEventListener('pointercancel', finishDrag);

  // Local keyboard shortcut fallback (Alt+Shift+F) + Escape to exit pseudo-fullscreen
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
    if (activeContainer) syncVncShadowStyles(activeContainer);
    scheduleUpdate();
  });

  window.addEventListener('resize', () => {
    if (btn.style.display !== 'none') {
      applyButtonPosition();
    }
  });

  // Replace setInterval with MutationObserver for zero-polling DOM detection
  const observer = new MutationObserver(() => {
    scheduleUpdate();
  });

  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['class', 'style', 'hidden', 'aria-hidden']
  });

  // Load initial settings & subscribe to live changes from popup
  chrome.storage.sync.get(DEFAULT_SETTINGS, (items) => {
    settings = {
      enabled: typeof items.enabled === 'boolean' ? items.enabled : true,
      aspectMode: items.aspectMode === 'contain' ? 'contain' : 'stretch',
      hideTakeControl: typeof items.hideTakeControl === 'boolean' ? items.hideTakeControl : true,
      hideArrows: typeof items.hideArrows === 'boolean' ? items.hideArrows : true,
      cropUrlBar: typeof items.cropUrlBar === 'boolean' ? items.cropUrlBar : true,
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
    if (changes.hideTakeControl) {
      settings.hideTakeControl = Boolean(changes.hideTakeControl.newValue);
    }
    if (changes.hideArrows) {
      settings.hideArrows = Boolean(changes.hideArrows.newValue);
    }
    if (changes.cropUrlBar) {
      settings.cropUrlBar = Boolean(changes.cropUrlBar.newValue);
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
      chrome.storage.sync.set({ buttonPos: null }, () => {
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
