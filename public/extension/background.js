const DEFAULT_SETTINGS = {
  enabled: true,
  autoFullscreen: false,
  aspectMode: 'stretch',
  buttonPos: null,
  buttonColor: '#0f172a',
  buttonOpacity: 100,
  buttonRadius: 10
};

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.sync.get(DEFAULT_SETTINGS, (items) => {
    chrome.storage.sync.set({
      enabled: typeof items.enabled === 'boolean' ? items.enabled : DEFAULT_SETTINGS.enabled,
      autoFullscreen: typeof items.autoFullscreen === 'boolean' ? items.autoFullscreen : DEFAULT_SETTINGS.autoFullscreen,
      aspectMode: items.aspectMode === 'contain' ? 'contain' : 'stretch',
      buttonPos: items.buttonPos ?? null,
      buttonColor: typeof items.buttonColor === 'string' ? items.buttonColor : DEFAULT_SETTINGS.buttonColor,
      buttonOpacity: typeof items.buttonOpacity === 'number' ? items.buttonOpacity : DEFAULT_SETTINGS.buttonOpacity,
      buttonRadius: typeof items.buttonRadius === 'number' ? items.buttonRadius : DEFAULT_SETTINGS.buttonRadius
    });
  });
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'toggle-fullscreen') return;

  try {
    const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!activeTab || typeof activeTab.id !== 'number') return;

    await chrome.tabs.sendMessage(activeTab.id, { type: 'TOGGLE_FULLSCREEN' });
  } catch {
    // Active tab is not on gemini.google.com or content script is not injected yet.
  }
});
