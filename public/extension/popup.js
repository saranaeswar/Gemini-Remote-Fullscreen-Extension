const DEFAULT_SETTINGS = {
  enabled: true,
  aspectMode: 'stretch',
  cropTabsUrl: true,
  cropUrlBar: true,
  hideTakeControl: true,
  hideArrows: true,
  buttonPos: null
};

const toggleEnabled = document.getElementById('toggle-enabled');
const modeStretchBtn = document.getElementById('mode-stretch');
const modeContainBtn = document.getElementById('mode-contain');
const toggleFsBtn = document.getElementById('btn-toggle-fs');
const resetPosBtn = document.getElementById('btn-reset-pos');
const tabStatusEl = document.getElementById('tab-status');
const shortcutKbd = document.getElementById('shortcut-kbd');
const copyShortcutsBtn = document.getElementById('btn-copy-shortcuts');
const onOffButtons = Array.from(document.querySelectorAll('.onoff-btn'));

let activeTabId = null;

function renderAspectMode(mode) {
  const isContain = mode === 'contain';
  modeStretchBtn.classList.toggle('active', !isContain);
  modeContainBtn.classList.toggle('active', isContain);
  modeStretchBtn.setAttribute('aria-checked', String(!isContain));
  modeContainBtn.setAttribute('aria-checked', String(isContain));
}

function renderOnOffGroup(settingKey, isOn) {
  onOffButtons.forEach((btn) => {
    if (btn.dataset.setting !== settingKey) return;
    const btnIsOn = btn.dataset.value === 'true';
    btn.classList.toggle('active-on', isOn && btnIsOn);
    btn.classList.toggle('active-off', !isOn && !btnIsOn);
    btn.setAttribute('aria-pressed', String(isOn === btnIsOn));
  });
}

function applySettingsToUI(items) {
  toggleEnabled.checked = typeof items.enabled === 'boolean' ? items.enabled : true;
  renderAspectMode(items.aspectMode === 'contain' ? 'contain' : 'stretch');
  renderOnOffGroup('cropTabsUrl', typeof items.cropTabsUrl === 'boolean' ? items.cropTabsUrl : true);
  renderOnOffGroup('cropUrlBar', typeof items.cropUrlBar === 'boolean' ? items.cropUrlBar : true);
  renderOnOffGroup('hideTakeControl', typeof items.hideTakeControl === 'boolean' ? items.hideTakeControl : true);
  renderOnOffGroup('hideArrows', typeof items.hideArrows === 'boolean' ? items.hideArrows : true);
}

function loadSettings() {
  // Render defaults immediately so every ON/OFF state is visible without waiting
  applySettingsToUI(DEFAULT_SETTINGS);

  if (!chrome.storage || !chrome.storage.sync) return;
  chrome.storage.sync.get(DEFAULT_SETTINGS, (items) => {
    if (chrome.runtime && chrome.runtime.lastError) return;
    applySettingsToUI(items || DEFAULT_SETTINGS);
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

onOffButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const settingKey = btn.dataset.setting;
    const value = btn.dataset.value === 'true';
    if (!settingKey) return;
    renderOnOffGroup(settingKey, value);
    chrome.storage.sync.set({ [settingKey]: value });
  });
});

modeStretchBtn.addEventListener('click', () => {
  renderAspectMode('stretch');
  chrome.storage.sync.set({ aspectMode: 'stretch' });
});

modeContainBtn.addEventListener('click', () => {
  renderAspectMode('contain');
  chrome.storage.sync.set({ aspectMode: 'contain' });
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

if (chrome.storage && chrome.storage.onChanged) {
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'sync') return;
    if (changes.enabled) toggleEnabled.checked = Boolean(changes.enabled.newValue);
    if (changes.aspectMode) {
      renderAspectMode(changes.aspectMode.newValue === 'contain' ? 'contain' : 'stretch');
    }
    if (changes.cropTabsUrl) renderOnOffGroup('cropTabsUrl', Boolean(changes.cropTabsUrl.newValue));
    if (changes.cropUrlBar) renderOnOffGroup('cropUrlBar', Boolean(changes.cropUrlBar.newValue));
    if (changes.hideTakeControl) {
      renderOnOffGroup('hideTakeControl', Boolean(changes.hideTakeControl.newValue));
    }
    if (changes.hideArrows) renderOnOffGroup('hideArrows', Boolean(changes.hideArrows.newValue));
  });
}

loadSettings();
loadShortcut();
detectActiveTab();
