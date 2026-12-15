export type AspectMode = 'stretch' | 'contain';

export interface ButtonPosition {
  left: number;
  top: number;
}

export interface ExtensionFileEntry {
  path: string;
  label: string;
  role: string;
  language: string;
  content: string;
}

export const EXTENSION_FILE_MANIFEST: Omit<ExtensionFileEntry, 'content'>[] = [
  {
    path: 'manifest.json',
    label: 'manifest.json',
    role: 'Manifest V3 config, icons, storage permission, and Alt+Shift+F command',
    language: 'json'
  },
  {
    path: 'content.js',
    label: 'content.js',
    role: 'MutationObserver detection, Shadow DOM button, dragging, and fallback selectors',
    language: 'javascript'
  },
  {
    path: 'content.css',
    label: 'content.css',
    role: 'Fullscreen and CSS fallback scaling rules for stretch and aspect-ratio modes',
    language: 'css'
  },
  {
    path: 'background.js',
    label: 'background.js',
    role: 'Default chrome.storage setup and keyboard command message dispatcher',
    language: 'javascript'
  },
  {
    path: 'popup.html',
    label: 'popup.html',
    role: 'Extension toolbar popup markup',
    language: 'html'
  },
  {
    path: 'popup.css',
    label: 'popup.css',
    role: 'Popup layout and high-contrast toggle styling',
    language: 'css'
  },
  {
    path: 'popup.js',
    label: 'popup.js',
    role: 'Popup state sync with chrome.storage.sync and active Gemini tab messaging',
    language: 'javascript'
  }
];
