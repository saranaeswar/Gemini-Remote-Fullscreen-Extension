import { useState } from 'react';
import JSZip from 'jszip';
import { motion } from 'motion/react';
import { Download } from 'lucide-react';
import { InstallGuide } from './components/InstallGuide';
import { SimulatorWorkspace } from './components/SimulatorWorkspace';
import { EXTENSION_FILE_MANIFEST } from './types/extension';

export default function App() {
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleDownloadZip = async () => {
    if (downloading) return;
    setDownloading(true);
    setError(null);
    try {
      const zip = new JSZip();
      const folder = zip.folder('gemini-remote-fullscreen');
      if (!folder) throw new Error('Unable to initialize ZIP archive');

      const cacheBust = Date.now();
      await Promise.all(
        EXTENSION_FILE_MANIFEST.map(async (meta) => {
          const res = await fetch(`/extension/${meta.path}?v=${cacheBust}`, {
            cache: 'no-store'
          });
          if (!res.ok) {
            throw new Error(`Failed to load ${meta.path} (${res.status})`);
          }
          const content = await res.text();
          folder.file(meta.path, content);
        })
      );

      const iconSizes = [16, 48, 128] as const;
      await Promise.all(
        iconSizes.map(async (size) => {
          const res = await fetch(`/extension/icons/icon${size}.png?v=${cacheBust}`, {
            cache: 'no-store'
          });
          if (!res.ok) throw new Error(`Missing icon${size}.png`);
          const buffer = await res.arrayBuffer();
          folder.file(`icons/icon${size}.png`, buffer);
        })
      );

      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'gemini-remote-browser-fullscreen-v3.0.0.zip';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to build extension ZIP.'
      );
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0b1120] text-slate-100 flex flex-col">
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 bg-[#0b1120]/90 backdrop-blur-md border-b border-slate-800/90">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            Gemini Fullscreen
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-400">
            <a
              href="#simulator"
              className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Simulator
            </a>
            <a
              href="#install-guide"
              className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Install Guide
            </a>
            <a
              href="#upgrades"
              className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Upgrades
            </a>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={handleDownloadZip}
              disabled={downloading}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-emerald-950 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{downloading ? 'Packaging...' : 'Download Extension .zip'}</span>
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1 max-w-6xl w-full mx-auto px-6">
        {/* Hero Section */}
        <section className="py-12 md:py-16">
          <div className="max-w-3xl">
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="inline-block mb-4"
            >
              <motion.span
                animate={{ backgroundPosition: ['0% 50%', '200% 50%'] }}
                transition={{ duration: 5, repeat: Infinity, ease: 'linear' }}
                style={{
                  backgroundImage:
                    'linear-gradient(90deg, #94a3b8 0%, #34d399 45%, #f8fafc 55%, #94a3b8 100%)',
                  backgroundSize: '200% 100%'
                }}
                className="font-display text-sm font-semibold tracking-wide bg-clip-text text-transparent"
              >
                Developed by Saranaeswar S
              </motion.span>
              <motion.div
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: 0.6, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
                className="h-[1.5px] mt-1 origin-left bg-gradient-to-r from-emerald-400 via-emerald-500/50 to-transparent"
              />
            </motion.div>

            <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-white [text-wrap:balance] leading-[1.12]">
              Gemini Remote Browser Fullscreen
            </h1>

            <p className="mt-4 text-base text-slate-300 leading-relaxed max-w-2xl">
              Expand Gemini&apos;s embedded remote browser to distortion-free fullscreen using dynamic aspect-ratio Cover or Fit scaling. Includes a toolbar popup, an in-fullscreen 6-toggle control bar, keyboard shortcuts, and saved chrome.storage.local settings.
            </p>

            {error && (
              <p className="mt-4 text-sm text-rose-300">{error}</p>
            )}

            <div className="mt-7 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={handleDownloadZip}
                disabled={downloading}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-emerald-950 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>{downloading ? 'Building ZIP Package...' : 'Download Extension (.zip)'}</span>
              </button>
              <a
                href="#install-guide"
                className="px-4 py-2.5 rounded-lg text-sm font-medium text-slate-200 border border-slate-700 hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                Chrome Install Steps
              </a>
            </div>
          </div>
        </section>

        <SimulatorWorkspace />

        <InstallGuide
          onDownloadZip={handleDownloadZip}
          downloading={downloading}
        />
      </main>

      <footer className="border-t border-slate-800/80 py-8 mt-8">
        <div className="max-w-6xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <span>Gemini Remote Browser Fullscreen</span>
          <motion.span
            animate={{ opacity: [0.7, 1, 0.7] }}
            transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
            className="font-display font-medium text-emerald-400"
          >
            Developed by Saranaeswar S
          </motion.span>
        </div>
      </footer>
    </div>
  );
}
