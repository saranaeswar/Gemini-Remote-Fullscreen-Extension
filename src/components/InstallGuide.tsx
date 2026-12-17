import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';

interface InstallGuideProps {
  onDownloadZip: () => void;
  downloading: boolean;
}

const INSTALL_STEPS = [
  {
    step: '01',
    title: 'Download and extract the extension folder',
    detail:
      'Click Download Extension .zip to save the complete package, then unzip it into a permanent folder (for example, Documents/gemini-remote-fullscreen).'
  },
  {
    step: '02',
    title: 'Open Chrome Extensions',
    detail:
      'Paste chrome://extensions into a new Chrome tab address bar and press Enter. Toggle Developer mode ON in the top-right corner.'
  },
  {
    step: '03',
    title: 'Load the unpacked extension',
    detail:
      'Click Load unpacked in the top-left toolbar, select the extracted folder, and confirm. Pin the extension to your toolbar for instant access to the popup switch and scaling mode.'
  },
  {
    step: '04',
    title: 'Customize your keyboard shortcut (optional)',
    detail:
      'Open chrome://extensions/shortcuts in Chrome to verify or rebind the Toggle Gemini Remote Browser Fullscreen shortcut (defaults to Alt+Shift+F).'
  },
  {
    step: '05',
    title: 'Use on Gemini',
    detail:
      'Start a Gemini task that opens the remote browser. The draggable FULLSCREEN button appears automatically, remembers where you place it, and lets you switch Stretch vs Keep Aspect Ratio scaling.'
  }
];

const UPGRADES = [
  {
    feature: 'Popup Controls & Storage',
    before: 'No popup UI or saved preferences',
    after: 'Popup with On/Off switch, Stretch vs Keep Aspect Ratio toggle, Reset Position, and chrome.storage.sync'
  },
  {
    feature: 'Keyboard Shortcut',
    before: 'Mouse click only',
    after: 'Alt+Shift+F keyboard shortcut plus local keydown and Escape fallback'
  },
  {
    feature: 'DOM Detection',
    before: '1000ms setInterval polling',
    after: 'MutationObserver throttled via requestAnimationFrame for zero idle polling'
  },
  {
    feature: 'Button Positioning',
    before: 'Fixed top-center button',
    after: 'Pointer-draggable button clamped to viewport and persisted across reloads'
  },
  {
    feature: 'Selector Resilience',
    before: 'Hardcoded .iframe-container selector',
    after: 'Multi-level fallback selectors plus open shadowRoot style injection inside vnc-viewer'
  },
  {
    feature: 'Fullscreen Overlay Cleanup',
    before: 'Take control and < > arrow buttons stay visible over fullscreen view',
    after: 'Auto-enabled ON/OFF switches in popup to hide Take control and round < > screenshot arrows in fullscreen'
  },
  {
    feature: 'Top URL & Title Bar Crop',
    before: 'Remote browser title and address bar remain visible at the top',
    after: 'Auto-enabled 6.2% top crop removes the remote URL bar in fullscreen with an ON/OFF toggle in popup'
  },
  {
    feature: 'Crop tabs+URL(Browser)',
    before: 'Chrome tab strip + search bar take space or get stretched vertically when cropped',
    after: 'Auto-enabled 8.3% top crop toggleable from the Gemini floating bar, inside fullscreen, and in the popup with uniform unstretched scaling'
  }
];

export const InstallGuide: React.FC<InstallGuideProps> = ({
  onDownloadZip,
  downloading
}) => {
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);

  const copyChromeUrl = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(url);
      setTimeout(() => setCopiedUrl(null), 1500);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <>
      <section id="install-guide" className="py-12 border-t border-slate-800/80">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-50">
              02. Load Unpacked in Chrome
            </h2>
            <p className="mt-1.5 text-sm text-slate-400 max-w-2xl">
              Follow these steps to install the extension locally in Google Chrome, Brave, Edge, or Arc.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => copyChromeUrl('chrome://extensions')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-mono bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 transition-colors whitespace-nowrap cursor-pointer"
            >
              {copiedUrl === 'chrome://extensions' ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-slate-400" />
              )}
              <span>chrome://extensions</span>
            </button>
            <button
              type="button"
              onClick={() => copyChromeUrl('chrome://extensions/shortcuts')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-mono bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 transition-colors whitespace-nowrap cursor-pointer"
            >
              {copiedUrl === 'chrome://extensions/shortcuts' ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-slate-400" />
              )}
              <span>chrome://extensions/shortcuts</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {INSTALL_STEPS.map((item) => (
            <div
              key={item.step}
              className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 flex flex-col justify-between"
            >
              <div>
                <div className="text-xs font-mono font-semibold text-emerald-400 mb-2 tabular-nums">
                  Step {item.step}
                </div>
                <h3 className="text-base font-semibold text-slate-100">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm text-slate-400 leading-relaxed">
                  {item.detail}
                </p>
              </div>
            </div>
          ))}

          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 flex flex-col justify-between">
            <div>
              <div className="text-xs font-mono font-semibold text-emerald-400 mb-2">
                Ready Package
              </div>
              <h3 className="text-base font-semibold text-slate-100">
                Download Complete Extension
              </h3>
              <p className="mt-2 text-sm text-slate-400 leading-relaxed">
                Includes all extension scripts, popup UI, and icons packaged together for immediate installation.
              </p>
            </div>
            <button
              type="button"
              onClick={onDownloadZip}
              disabled={downloading}
              className="mt-4 w-full py-2.5 px-4 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-emerald-950 text-xs font-semibold transition-colors cursor-pointer"
            >
              {downloading ? 'Packaging ZIP...' : 'Download Extension .zip'}
            </button>
          </div>
        </div>
      </section>

      <section id="upgrades" className="py-12 border-t border-slate-800/80">
        <div className="mb-6">
          <h2 className="text-2xl font-bold tracking-tight text-slate-50">
            03. Feature Upgrades
          </h2>
          <p className="mt-1.5 text-sm text-slate-400">
            Key improvements included in the upgraded extension.
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/60 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-900 text-xs font-semibold text-slate-300">
                  <th className="py-3 px-4">Capability</th>
                  <th className="py-3 px-4">Before</th>
                  <th className="py-3 px-4 text-emerald-400">Upgraded</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80 text-sm">
                {UPGRADES.map((row) => (
                  <tr key={row.feature} className="hover:bg-slate-800/30 transition-colors">
                    <td className="py-3 px-4 font-medium text-slate-100 whitespace-nowrap">
                      {row.feature}
                    </td>
                    <td className="py-3 px-4 text-slate-400">{row.before}</td>
                    <td className="py-3 px-4 text-slate-200">{row.after}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </>
  );
};
