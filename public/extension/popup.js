const DEFAULT_SETTINGS = {
  enabled: true,
  scaleMode: 'cover',
  showFsBar: true,
  cropSmall: true,
  cropTabsUrl: false,
  hideTakeControl: true,
  hideArrows: true,
  buttonPos: null
};

const toggleEnabled = document.getElementById('toggle-enabled');
const modeCoverBtn = document.getElementById('mode-cover');
const modeFitBtn = document.getElementById('mode-fit');
const toggleFsBtn = document.getElementById('btn-toggle-fs');
const resetPosBtn = document.getElementById('btn-reset-pos');
const tabStatusEl = document.getElementById('tab-status');
const shortcutKbd = document.getElementById('shortcut-kbd');
const copyShortcutsBtn = document.getElementById('btn-copy-shortcuts');
const onOffButtons = Array.from(document.querySelectorAll('.onoff-btn'));

let activeTabId = null;

function renderScaleMode(mode) {
  const isFit = mode === 'fit';
  modeCoverBtn.classList.toggle('active', !isFit);
  modeFitBtn.classList.toggle('active', isFit);
  modeCoverBtn.setAttribute('aria-checked', String(!isFit));
  modeFitBtn.setAttribute('aria-checked', String(isFit));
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

function loadSettings() {
  chrome.storage.local.get(DEFAULT_SETTINGS, (items) => {
    toggleEnabled.checked = typeof items.enabled === 'boolean' ? items.enabled : true;
    renderScaleMode(items.scaleMode === 'fit' ? 'fit' : 'cover');
    renderOnOffGroup('showFsBar', typeof items.showFsBar === 'boolean' ? items.showFsBar : true);
    renderOnOffGroup('cropSmall', typeof items.cropSmall === 'boolean' ? items.cropSmall : true);
    renderOnOffGroup('cropTabsUrl', typeof items.cropTabsUrl === 'boolean' ? items.cropTabsUrl : false);
    renderOnOffGroup('hideTakeControl', typeof items.hideTakeControl === 'boolean' ? items.hideTakeControl : true);
    renderOnOffGroup('hideArrows', typeof items.hideArrows === 'boolean' ? items.hideArrows : true);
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
  chrome.storage.local.set({ enabled: toggleEnabled.checked });
});

onOffButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const settingKey = btn.dataset.setting;
    const value = btn.dataset.value === 'true';
    if (!settingKey) return;
    renderOnOffGroup(settingKey, value);
    chrome.storage.local.set({ [settingKey]: value });
  });
});

modeCoverBtn.addEventListener('click', () => {
  renderScaleMode('cover');
  chrome.storage.local.set({ scaleMode: 'cover' });
});

modeFitBtn.addEventListener('click', () => {
  renderScaleMode('fit');
  chrome.storage.local.set({ scaleMode: 'fit' });
});

toggleFsBtn.addEventListener('click', () => {
  if (activeTabId === null) return;
  chrome.tabs.sendMessage(activeTabId, { type: 'TOGGLE_FULLSCREEN' }, () => {
    window.close();
  });
});

resetPosBtn.addEventListener('click', () => {
  chrome.storage.local.set({ buttonPos: null }, () => {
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

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== 'local') return;
  if (changes.scaleMode) {
    renderScaleMode(changes.scaleMode.newValue === 'fit' ? 'fit' : 'cover');
  }
  ['showFsBar', 'cropSmall', 'cropTabsUrl', 'hideTakeControl', 'hideArrows'].forEach((k) => {
    if (changes[k]) renderOnOffGroup(k, Boolean(changes[k].newValue));
  });
});

loadSettings();
loadShortcut();
detectActiveTab();
