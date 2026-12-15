const DEFAULT_SETTINGS = {
  enabled: true,
  autoFullscreen: false,
  aspectMode: 'stretch',
  buttonPos: null,
  buttonColor: '#0f172a',
  buttonOpacity: 100,
  buttonRadius: 10
};

const toggleEnabled = document.getElementById('toggle-enabled');
const toggleAutoFs = document.getElementById('toggle-auto-fs');
const modeStretchBtn = document.getElementById('mode-stretch');
const modeContainBtn = document.getElementById('mode-contain');
const inputBtnColor = document.getElementById('input-btn-color');
const inputBtnOpacity = document.getElementById('input-btn-opacity');
const inputBtnRadius = document.getElementById('input-btn-radius');
const valOpacity = document.getElementById('val-opacity');
const valRadius = document.getElementById('val-radius');
const resetStyleBtn = document.getElementById('btn-reset-style');
const swatchBtns = Array.from(document.querySelectorAll('.swatch'));
const toggleFsBtn = document.getElementById('btn-toggle-fs');
const resetPosBtn = document.getElementById('btn-reset-pos');
const tabStatusEl = document.getElementById('tab-status');
const shortcutKbd = document.getElementById('shortcut-kbd');
const copyShortcutsBtn = document.getElementById('btn-copy-shortcuts');

let activeTabId = null;

function renderAspectMode(mode) {
  const isContain = mode === 'contain';
  modeStretchBtn.classList.toggle('active', !isContain);
  modeContainBtn.classList.toggle('active', isContain);
  modeStretchBtn.setAttribute('aria-checked', String(!isContain));
  modeContainBtn.setAttribute('aria-checked', String(isContain));
}

function renderAppearance(color, opacity, radius) {
  const normalizedColor = color.toLowerCase();
  inputBtnColor.value = normalizedColor;
  swatchBtns.forEach((sw) => {
    sw.classList.toggle('active', (sw.dataset.color || '').toLowerCase() === normalizedColor);
  });

  inputBtnOpacity.value = String(opacity);
  valOpacity.textContent = `${opacity}%`;

  inputBtnRadius.value = String(radius);
  valRadius.textContent = `${radius}px`;
}

function loadSettings() {
  chrome.storage.sync.get(DEFAULT_SETTINGS, (items) => {
    toggleEnabled.checked = typeof items.enabled === 'boolean' ? items.enabled : true;
    toggleAutoFs.checked = typeof items.autoFullscreen === 'boolean' ? items.autoFullscreen : false;
    renderAspectMode(items.aspectMode === 'contain' ? 'contain' : 'stretch');

    const color = typeof items.buttonColor === 'string' ? items.buttonColor : DEFAULT_SETTINGS.buttonColor;
    const opacity = typeof items.buttonOpacity === 'number' ? items.buttonOpacity : DEFAULT_SETTINGS.buttonOpacity;
    const radius = typeof items.buttonRadius === 'number' ? items.buttonRadius : DEFAULT_SETTINGS.buttonRadius;
    renderAppearance(color, opacity, radius);
  });
}

function loadShortcut() {
  if (!chrome.commands || !chrome.commands.getAll) return;
  chrome.commands.getAll((commands) => {
    const cmd = commands.find((c) => c.name === 'toggle-fullscreen');
    shortcutKbd.textContent = cmd && cmd.shortcut ? cmd.shortcut : 'Not set';
  });
}

async function detectActiveTab() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || typeof tab.id !== 'number') {
      tabStatusEl.textContent = 'No active tab';
      toggleFsBtn.disabled = true;
      resetPosBtn.disabled = true;
      return;
    }

    activeTabId = tab.id;
    chrome.tabs.sendMessage(tab.id, { type: 'GET_STATE' }, (response) => {
      if (chrome.runtime.lastError || !response) {
        tabStatusEl.textContent = 'Open gemini.google.com to use';
        toggleFsBtn.disabled = true;
        return;
      }

      if (response.hasRemoteBrowser) {
        tabStatusEl.textContent = response.isFullscreen
          ? 'Remote browser in fullscreen'
          : 'Remote browser detected';
        toggleFsBtn.disabled = false;
      } else {
        tabStatusEl.textContent = 'Gemini open · waiting for remote browser';
        toggleFsBtn.disabled = true;
      }
    });
  } catch {
    tabStatusEl.textContent = 'Open gemini.google.com to use';
    toggleFsBtn.disabled = true;
  }
}

toggleEnabled.addEventListener('change', () => {
  chrome.storage.sync.set({ enabled: toggleEnabled.checked });
});

toggleAutoFs.addEventListener('change', () => {
  chrome.storage.sync.set({ autoFullscreen: toggleAutoFs.checked });
});

modeStretchBtn.addEventListener('click', () => {
  renderAspectMode('stretch');
  chrome.storage.sync.set({ aspectMode: 'stretch' });
});

modeContainBtn.addEventListener('click', () => {
  renderAspectMode('contain');
  chrome.storage.sync.set({ aspectMode: 'contain' });
});

swatchBtns.forEach((sw) => {
  sw.addEventListener('click', () => {
    const color = sw.dataset.color || DEFAULT_SETTINGS.buttonColor;
    renderAppearance(color, Number(inputBtnOpacity.value), Number(inputBtnRadius.value));
    chrome.storage.sync.set({ buttonColor: color });
  });
});

inputBtnColor.addEventListener('input', () => {
  const color = inputBtnColor.value;
  renderAppearance(color, Number(inputBtnOpacity.value), Number(inputBtnRadius.value));
  chrome.storage.sync.set({ buttonColor: color });
});

inputBtnOpacity.addEventListener('input', () => {
  const opacity = Number(inputBtnOpacity.value);
  valOpacity.textContent = `${opacity}%`;
  chrome.storage.sync.set({ buttonOpacity: opacity });
});

inputBtnRadius.addEventListener('input', () => {
  const radius = Number(inputBtnRadius.value);
  valRadius.textContent = `${radius}px`;
  chrome.storage.sync.set({ buttonRadius: radius });
});

resetStyleBtn.addEventListener('click', () => {
  renderAppearance(
    DEFAULT_SETTINGS.buttonColor,
    DEFAULT_SETTINGS.buttonOpacity,
    DEFAULT_SETTINGS.buttonRadius
  );
  chrome.storage.sync.set({
    buttonColor: DEFAULT_SETTINGS.buttonColor,
    buttonOpacity: DEFAULT_SETTINGS.buttonOpacity,
    buttonRadius: DEFAULT_SETTINGS.buttonRadius
  });
});

toggleFsBtn.addEventListener('click', () => {
  if (activeTabId === null) return;
  chrome.tabs.sendMessage(activeTabId, { type: 'TOGGLE_FULLSCREEN' }, () => {
    window.close();
  });
});

resetPosBtn.addEventListener('click', () => {
  chrome.storage.sync.set({ buttonPos: null }, () => {
    if (activeTabId !== null) {
      chrome.tabs.sendMessage(activeTabId, { type: 'RESET_POSITION' }, () => {
        void chrome.runtime.lastError;
      });
    }
    const prev = resetPosBtn.textContent;
    resetPosBtn.textContent = 'Position Reset';
    setTimeout(() => {
      resetPosBtn.textContent = prev;
    }, 1200);
  });
});

copyShortcutsBtn.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText('chrome://extensions/shortcuts');
    copyShortcutsBtn.textContent = 'Copied URL';
    setTimeout(() => {
      copyShortcutsBtn.textContent = 'Customize';
    }, 1500);
  } catch {
    copyShortcutsBtn.textContent = 'chrome://extensions/shortcuts';
  }
});

loadSettings();
loadShortcut();
detectActiveTab();
