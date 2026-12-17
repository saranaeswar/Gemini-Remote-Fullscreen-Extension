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

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get(DEFAULT_SETTINGS, (items) => {
    chrome.storage.local.set({
      enabled: typeof items.enabled === 'boolean' ? items.enabled : DEFAULT_SETTINGS.enabled,
      scaleMode: items.scaleMode === 'fit' ? 'fit' : 'cover',
      showFsBar: typeof items.showFsBar === 'boolean' ? items.showFsBar : DEFAULT_SETTINGS.showFsBar,
      cropSmall: typeof items.cropSmall === 'boolean' ? items.cropSmall : DEFAULT_SETTINGS.cropSmall,
      cropTabsUrl: typeof items.cropTabsUrl === 'boolean' ? items.cropTabsUrl : DEFAULT_SETTINGS.cropTabsUrl,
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
