const DEFAULT_SETTINGS = {
  enabled: true,
  aspectMode: 'stretch',
  cropTabsUrl: true,
  cropUrlBar: true,
  hideTakeControl: true,
  hideArrows: true,
  buttonPos: null
};

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.sync.get(DEFAULT_SETTINGS, (items) => {
    chrome.storage.sync.set({
      enabled: typeof items.enabled === 'boolean' ? items.enabled : DEFAULT_SETTINGS.enabled,
      aspectMode: items.aspectMode === 'contain' ? 'contain' : 'stretch',
      cropTabsUrl: typeof items.cropTabsUrl === 'boolean' ? items.cropTabsUrl : DEFAULT_SETTINGS.cropTabsUrl,
      cropUrlBar: typeof items.cropUrlBar === 'boolean' ? items.cropUrlBar : DEFAULT_SETTINGS.cropUrlBar,
      hideTakeControl: typeof items.hideTakeControl === 'boolean' ? items.hideTakeControl : DEFAULT_SETTINGS.hideTakeControl,
      hideArrows: typeof items.hideArrows === 'boolean' ? items.hideArrows : DEFAULT_SETTINGS.hideArrows,
      buttonPos: items.buttonPos ?? null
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
