(() => {
  'use strict';

  if (window.__brocodeGeminiFsLoaded) return;
  window.__brocodeGeminiFsLoaded = true;

  const DEFAULT_SETTINGS = {
    enabled: true,
    autoFullscreen: false,
    aspectMode: 'stretch', // 'stretch' | 'contain'
    buttonPos: null,
    buttonColor: '#0f172a',
    buttonOpacity: 100,
    buttonRadius: 10
  };

  let settings = { ...DEFAULT_SETTINGS };
  let activeContainer = null;
  const autoTriggeredContainers = new WeakSet();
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
      transition: filter 150ms ease, border-color 150ms ease, box-shadow 150ms ease, opacity 150ms ease;
    }
    .fs-btn:hover {
      filter: brightness(1.12);
      border-color: #10b981;
      box-shadow: 0 12px 28px -5px rgba(16, 185, 129, 0.25), 0 0 0 1px rgba(16, 185, 129, 0.35);
    }
    .fs-btn.dragging {
      cursor: grabbing;
      transition: none;
    }
    .fs-btn.active {
      border-color: #34d399;
      box-shadow: 0 12px 28px -5px rgba(16, 185, 129, 0.35), 0 0 0 1px rgba(52, 211, 153, 0.55);
    }
    .grip {
      display: inline-flex;
      align-items: center;
      opacity: 0.65;
      flex-shrink: 0;
    }
    .icon {
      display: inline-flex;
      align-items: center;
      color: #10b981;
      flex-shrink: 0;
    }
    .fs-btn.light-surface .icon {
      color: #059669;
    }
    .fs-btn.active .icon {
      color: currentColor;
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

  function isLightHexColor(hex) {
    if (typeof hex !== 'string') return false;
    const clean = hex.replace('#', '').trim();
    if (!/^[0-9a-fA-F]{6}$/.test(clean)) return false;
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return luminance > 0.62;
  }

  function applyButtonStyle() {
    const color = /^#[0-9a-fA-F]{6}$/.test(settings.buttonColor)
      ? settings.buttonColor
      : DEFAULT_SETTINGS.buttonColor;
    const opacityNum = Number.isFinite(Number(settings.buttonOpacity))
      ? Math.min(100, Math.max(25, Number(settings.buttonOpacity)))
      : DEFAULT_SETTINGS.buttonOpacity;
    const radiusNum = Number.isFinite(Number(settings.buttonRadius))
      ? Math.min(28, Math.max(0, Number(settings.buttonRadius)))
      : DEFAULT_SETTINGS.buttonRadius;

    const isLight = isLightHexColor(color);
    btn.style.backgroundColor = color;
    btn.style.color = isLight ? '#0f172a' : '#ffffff';
    btn.style.opacity = String(opacityNum / 100);
    btn.style.borderRadius = `${radiusNum}px`;
    btn.classList.toggle('light-surface', isLight);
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

  // Inject scaling styles inside vnc-viewer's open shadowRoot if Gemini uses Shadow DOM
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

    styleEl.textContent = isFs
      ? `
        :host {
          width: 100vw !important;
          height: 100vh !important;
          max-width: none !important;
          max-height: none !important;
          display: block !important;
        }
        canvas, video, img, iframe {
          width: 100vw !important;
          height: 100vh !important;
          max-width: none !important;
          max-height: none !important;
          object-fit: ${fit} !important;
          position: fixed !important;
          left: 0 !important;
          top: 0 !important;
          transform: none !important;
        }
      `
      : '';
  }

  function applyTargetAttributes(container) {
    if (activeContainer && activeContainer !== container) {
      activeContainer.removeAttribute('data-brocode-fs-target');
      activeContainer.removeAttribute('data-brocode-aspect');
      activeContainer.classList.remove('brocode-pseudo-fullscreen');
    }

    activeContainer = container;
    if (!container) return;

    container.setAttribute('data-brocode-fs-target', 'true');
    container.setAttribute('data-brocode-aspect', settings.aspectMode === 'contain' ? 'contain' : 'stretch');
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
      // Fallback if triggered via background command or auto-fullscreen without user gesture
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

  function updateButtonUI() {
    mountHost();
    applyButtonStyle();

    const container = findRemoteBrowserContainer();
    applyTargetAttributes(container);

    // Optional Auto-Fullscreen: trigger once per newly detected container
    if (
      settings.enabled &&
      settings.autoFullscreen &&
      container &&
      !autoTriggeredContainers.has(container)
    ) {
      autoTriggeredContainers.add(container);
      if (!isCurrentlyFullscreen()) {
        enterFullscreen(container);
        return;
      }
    }

    const shouldShow = Boolean(settings.enabled && container);
    const fsActive = isCurrentlyFullscreen();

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
      autoFullscreen: typeof items.autoFullscreen === 'boolean' ? items.autoFullscreen : false,
      aspectMode: items.aspectMode === 'contain' ? 'contain' : 'stretch',
      buttonPos: items.buttonPos ?? null,
      buttonColor: typeof items.buttonColor === 'string' ? items.buttonColor : DEFAULT_SETTINGS.buttonColor,
      buttonOpacity: typeof items.buttonOpacity === 'number' ? items.buttonOpacity : DEFAULT_SETTINGS.buttonOpacity,
      buttonRadius: typeof items.buttonRadius === 'number' ? items.buttonRadius : DEFAULT_SETTINGS.buttonRadius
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
    if (changes.autoFullscreen) {
      settings.autoFullscreen = Boolean(changes.autoFullscreen.newValue);
      if (settings.autoFullscreen && settings.enabled) {
        const current = findRemoteBrowserContainer();
        if (current && !isCurrentlyFullscreen()) {
          autoTriggeredContainers.add(current);
          enterFullscreen(current);
        }
      }
    }
    if (changes.aspectMode) {
      settings.aspectMode = changes.aspectMode.newValue === 'contain' ? 'contain' : 'stretch';
    }
    if (changes.buttonPos) {
      settings.buttonPos = changes.buttonPos.newValue ?? null;
    }
    if (changes.buttonColor) {
      settings.buttonColor = typeof changes.buttonColor.newValue === 'string'
        ? changes.buttonColor.newValue
        : DEFAULT_SETTINGS.buttonColor;
    }
    if (changes.buttonOpacity) {
      settings.buttonOpacity = typeof changes.buttonOpacity.newValue === 'number'
        ? changes.buttonOpacity.newValue
        : DEFAULT_SETTINGS.buttonOpacity;
    }
    if (changes.buttonRadius) {
      settings.buttonRadius = typeof changes.buttonRadius.newValue === 'number'
        ? changes.buttonRadius.newValue
        : DEFAULT_SETTINGS.buttonRadius;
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
