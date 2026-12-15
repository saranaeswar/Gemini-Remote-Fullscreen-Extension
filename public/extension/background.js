const DEFAULT_SETTINGS = {
  enabled: true,
  aspectMode: 'stretch',
  buttonPos: null
};

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.sync.get(DEFAULT_SETTINGS, (items) => {
    chrome.storage.sync.set({
      enabled: typeof items.enabled === 'boolean' ? items.enabled : DEFAULT_SETTINGS.enabled,
      aspectMode: items.aspectMode === 'contain' ? 'contain' : 'stretch',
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
