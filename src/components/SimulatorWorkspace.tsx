import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { GripVertical, Maximize2, Minimize2, Monitor, RotateCcw } from 'lucide-react';
import type { AspectMode, ButtonPosition } from '../types/extension';

const STORAGE_KEY = 'brocode_gemini_fs_sim_v4';
const CROP_SMALL = 0.062;
const CROP_LARGE = 0.083;

type FsBarMode = 'fill' | 'mid' | 'fit';
type FsCropAmount = 0 | 0.062 | 0.083;

interface SimState {
  enabled: boolean;
  aspectMode: AspectMode;
  cropTopBar: boolean;
  cropUrlBar: boolean;
  hideTakeControl: boolean;
  hideArrows: boolean;
  buttonPos: ButtonPosition | null;
}

const DEFAULT_SIM_STATE: SimState = {
  enabled: true,
  aspectMode: 'stretch',
  cropTopBar: true,
  cropUrlBar: true,
  hideTakeControl: true,
  hideArrows: true,
  buttonPos: null
};

export const SimulatorWorkspace: React.FC = () => {
  const [simState, setSimState] = useState<SimState>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<SimState>;
        return {
          enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
          aspectMode: parsed.aspectMode === 'contain' ? 'contain' : 'stretch',
          cropTopBar: typeof parsed.cropTopBar === 'boolean' ? parsed.cropTopBar : true,
          cropUrlBar: typeof parsed.cropUrlBar === 'boolean' ? parsed.cropUrlBar : true,
          hideTakeControl:
            typeof parsed.hideTakeControl === 'boolean' ? parsed.hideTakeControl : true,
          hideArrows: typeof parsed.hideArrows === 'boolean' ? parsed.hideArrows : true,
          buttonPos:
            parsed.buttonPos &&
            typeof parsed.buttonPos.left === 'number' &&
            typeof parsed.buttonPos.top === 'number'
              ? parsed.buttonPos
              : null
        };
      }
    } catch {
      // Ignore storage errors
    }
    return DEFAULT_SIM_STATE;
  });

  const [fsBarMode, setFsBarMode] = useState<FsBarMode>(() =>
    simState.aspectMode === 'contain' ? 'fit' : 'fill'
  );
  const [fsCropAmount, setFsCropAmount] = useState<FsCropAmount>(() =>
    simState.cropUrlBar ? CROP_SMALL : 0
  );

  const [remoteActive, setRemoteActive] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [resetFeedback, setResetFeedback] = useState(false);
  const [shortcutFeedback, setShortcutFeedback] = useState(false);

  const viewportRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const dragMeta = useRef({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    originLeft: 0,
    originTop: 0
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(simState));
    } catch {
      // Ignore storage errors
    }
  }, [simState]);

  const toggleFullscreen = useCallback(() => {
    if (!simState.enabled || !remoteActive) return;
    setIsFullscreen((prev) => !prev);
  }, [simState.enabled, remoteActive]);

  useEffect(() => {
    if (!simState.enabled || !remoteActive) {
      setIsFullscreen(false);
    }
  }, [simState.enabled, remoteActive]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFullscreen) {
        setIsFullscreen(false);
        return;
      }
      if (e.altKey && e.shiftKey && (e.key === 'F' || e.key === 'f' || e.code === 'KeyF')) {
        if (simState.enabled && remoteActive) {
          e.preventDefault();
          toggleFullscreen();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullscreen, simState.enabled, remoteActive, toggleFullscreen]);

  const getClampedPosition = useCallback((left: number, top: number): ButtonPosition => {
    const vp = viewportRef.current;
    const btn = buttonRef.current;
    if (!vp) return { left, top };
    const vpRect = vp.getBoundingClientRect();
    const btnWidth = btn ? btn.offsetWidth : 148;
    const btnHeight = btn ? btn.offsetHeight : 38;
    const margin = 10;
    const maxLeft = Math.max(margin, vpRect.width - btnWidth - margin);
    const maxTop = Math.max(margin, vpRect.height - btnHeight - margin);
    return {
      left: Math.round(Math.min(Math.max(margin, left), maxLeft)),
      top: Math.round(Math.min(Math.max(margin, top), maxTop))
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 || !viewportRef.current || !buttonRef.current) return;
    const vpRect = viewportRef.current.getBoundingClientRect();
    const btnRect = buttonRef.current.getBoundingClientRect();
    dragMeta.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      originLeft: btnRect.left - vpRect.left,
      originTop: btnRect.top - vpRect.top
    };
    setIsDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!dragMeta.current.active) return;
    const dx = e.clientX - dragMeta.current.startX;
    const dy = e.clientY - dragMeta.current.startY;
    if (!dragMeta.current.moved && Math.hypot(dx, dy) > 5) {
      dragMeta.current.moved = true;
    }
    if (!dragMeta.current.moved) return;

    const next = getClampedPosition(
      dragMeta.current.originLeft + dx,
      dragMeta.current.originTop + dy
    );
    setSimState((prev) => ({ ...prev, buttonPos: next }));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!dragMeta.current.active) return;
    const wasMoved = dragMeta.current.moved;
    dragMeta.current.active = false;
    setIsDragging(false);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
    if (!wasMoved) {
      toggleFullscreen();
    }
  };

  const resetPosition = () => {
    setSimState((prev) => ({ ...prev, buttonPos: null }));
    setResetFeedback(true);
    setTimeout(() => setResetFeedback(false), 1200);
  };

  const copyShortcutUrl = async () => {
    try {
      await navigator.clipboard.writeText('chrome://extensions/shortcuts');
      setShortcutFeedback(true);
      setTimeout(() => setShortcutFeedback(false), 1400);
    } catch {
      // Ignore clipboard failure
    }
  };

  const effectiveMode: FsBarMode = simState.cropTopBar
    ? fsBarMode
    : simState.aspectMode === 'contain'
      ? 'fit'
      : 'fill';

  const effectiveCrop: FsCropAmount = simState.cropTopBar
    ? fsCropAmount
    : simState.cropUrlBar
      ? CROP_SMALL
      : 0;

  const buttonStyle: React.CSSProperties = simState.buttonPos
    ? {
        left: `${simState.buttonPos.left}px`,
        top: `${simState.buttonPos.top}px`,
        transform: 'none'
      }
    : {
        left: '50%',
        top: isFullscreen && simState.cropTopBar ? '48px' : '12px',
        transform: 'translateX(-50%)'
      };

  const frameClass =
    effectiveMode === 'fill'
      ? 'w-full h-full bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950 flex flex-col justify-between transition-all duration-200 overflow-hidden'
      : effectiveMode === 'mid'
        ? 'w-[85%] h-full bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950 border-x border-slate-800 flex flex-col justify-between transition-all duration-200 overflow-hidden'
        : 'h-full aspect-[4/3] max-w-full bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950 border-x border-slate-800 flex flex-col justify-between transition-all duration-200 overflow-hidden';

  return (
    <section id="simulator" className="py-12 border-t border-slate-800/80">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-50">
            01. Interactive Extension Simulator
          </h2>
          <p className="mt-1.5 text-sm text-slate-400 max-w-2xl">
            Test the toolbar popup, drag the floating button anywhere inside the Gemini viewport, switch the in-fullscreen toolbar controls, or press <kbd className="px-1.5 py-0.5 text-xs bg-slate-800 border border-slate-700 rounded text-slate-200">Alt+Shift+F</kbd>.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setRemoteActive((v) => !v)}
            className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {remoteActive ? 'Simulate Remote Browser Closed' : 'Simulate Remote Browser Active'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left 8 cols: Simulated Gemini.google.com Remote Browser */}
        <div className="lg:col-span-8">
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 overflow-hidden">
            <div className="flex items-center justify-between gap-4 px-4 py-2.5 bg-slate-900 border-b border-slate-800 text-xs text-slate-400">
              <div className="flex items-center gap-2 font-mono truncate">
                <span className="text-slate-300">https://gemini.google.com/app</span>
                <span aria-hidden="true">·</span>
                <span className="text-slate-500">
                  {remoteActive ? '.iframe-container > vnc-viewer' : 'No remote browser in DOM'}
                </span>
              </div>
              <div className="font-mono text-slate-400 shrink-0 tabular-nums">
                {simState.buttonPos
                  ? `x:${simState.buttonPos.left} y:${simState.buttonPos.top}`
                  : 'pos:auto-center'}
              </div>
            </div>

            <div
              ref={viewportRef}
              className="relative w-full h-[520px] bg-black overflow-hidden select-none"
            >
              {!isFullscreen && (
                <div className="absolute inset-0 bg-[#131314] flex flex-col items-center justify-center p-6">
                  {remoteActive ? (
                    <div className="w-full max-w-xl border border-slate-700/70 rounded-xl bg-black overflow-hidden">
                      <div className="flex items-center justify-between px-3 py-2 bg-[#1e1f20] border-b border-slate-800 text-xs text-slate-300">
                        <span>Gemini Remote Browser</span>
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-[11px] text-slate-200">
                            Take control
                          </span>
                          <span className="text-slate-500 font-mono">1280 × 800</span>
                        </div>
                      </div>
                      <div className="relative h-72 bg-black flex items-center justify-center">
                        <span
                          aria-hidden="true"
                          className="absolute left-3 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-slate-800/90 border border-slate-700 text-slate-200 flex items-center justify-center text-xs font-mono"
                        >
                          &lt;
                        </span>
                        <span
                          aria-hidden="true"
                          className="absolute right-3 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-slate-800/90 border border-slate-700 text-slate-200 flex items-center justify-center text-xs font-mono"
                        >
                          &gt;
                        </span>
                        <div className="w-4/5 h-full bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950 border-x border-slate-800 flex flex-col justify-between overflow-hidden">
                          <div className="px-3 py-1 bg-slate-950/90 border-b border-slate-800 flex items-center justify-between text-[10px] font-mono text-slate-500">
                            <span>Remote Tab Strip</span>
                            <span>New Tab</span>
                          </div>
                          <div className="px-3 py-1.5 bg-slate-900/90 border-b border-slate-800 flex items-center justify-between text-[10px] font-mono text-slate-400">
                            <span className="truncate">https://remote-session.internal/workspace</span>
                            <span className="text-slate-600 shrink-0">Address Bar</span>
                          </div>
                          <div className="p-4 space-y-2.5 my-auto">
                            <div className="h-4 w-2/3 rounded bg-emerald-500/20 border border-emerald-500/30" />
                            <div className="h-3 w-full rounded bg-slate-800" />
                            <div className="h-3 w-5/6 rounded bg-slate-800" />
                          </div>
                          <div className="px-4 pb-3 text-[11px] font-mono text-slate-400">
                            Black side bars &amp; remote URL bar visible before fullscreen
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="text-center max-w-sm">
                      <Monitor className="w-8 h-8 text-slate-600 mx-auto mb-3" />
                      <p className="text-sm font-medium text-slate-300">
                        Remote browser container is not in the page DOM
                      </p>
                      <p className="text-xs text-slate-500 mt-1">
                        MutationObserver automatically hides the floating button until Gemini opens a remote browser session.
                      </p>
                    </div>
                  )}
                </div>
              )}

              {isFullscreen && remoteActive && (
                <div className="absolute inset-0 bg-black flex items-center justify-center overflow-hidden">
                  {/* In-fullscreen .fs-bar toggled by "Crop Top URL & Title Bar" */}
                  {simState.cropTopBar && (
                    <div
                      className="absolute top-2 left-1/2 -translate-x-1/2 z-40 flex items-center gap-1.5 opacity-45 hover:opacity-100 transition-opacity duration-200"
                      role="toolbar"
                      aria-label="In-fullscreen display and crop bar"
                    >
                      {(
                        [
                          ['fill', 'Fill'],
                          ['mid', 'Balanced'],
                          ['fit', 'Fit'],
                          ['crop1', 'Crop bar'],
                          ['crop2', 'Crop tabs+URL']
                        ] as const
                      ).map(([key, label]) => {
                        const isActive =
                          key === effectiveMode ||
                          (key === 'crop1' && effectiveCrop === CROP_SMALL) ||
                          (key === 'crop2' && effectiveCrop === CROP_LARGE);
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => {
                              if (key === 'crop1') {
                                setFsCropAmount((c) => (c === CROP_SMALL ? 0 : CROP_SMALL));
                              } else if (key === 'crop2') {
                                setFsCropAmount((c) => (c === CROP_LARGE ? 0 : CROP_LARGE));
                              } else {
                                setFsBarMode(key);
                              }
                            }}
                            className={`px-2.5 py-1 text-[11px] font-medium rounded-md border whitespace-nowrap cursor-pointer transition-colors ${
                              isActive
                                ? 'bg-[#0a0] border-[#0a0] text-white'
                                : 'bg-[#222] border-[#555] text-white hover:bg-[#333]'
                            }`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {!simState.hideArrows && (
                    <>
                      <span
                        aria-hidden="true"
                        className="absolute left-3 top-1/2 -translate-y-1/2 z-20 w-8 h-8 rounded-full bg-slate-800/90 border border-slate-700 text-slate-200 flex items-center justify-center text-xs font-mono"
                      >
                        &lt;
                      </span>
                      <span
                        aria-hidden="true"
                        className="absolute right-3 top-1/2 -translate-y-1/2 z-20 w-8 h-8 rounded-full bg-slate-800/90 border border-slate-700 text-slate-200 flex items-center justify-center text-xs font-mono"
                      >
                        &gt;
                      </span>
                    </>
                  )}

                  {!simState.hideTakeControl && (
                    <span className="absolute top-3 right-3 z-20 px-2.5 py-1 rounded bg-slate-800/95 border border-slate-700 text-[11px] font-medium text-slate-100">
                      Take control
                    </span>
                  )}

                  <div className={frameClass}>
                    {effectiveCrop === 0 && (
                      <div className="px-4 py-1.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between text-[10px] font-mono text-slate-500">
                        <span>Remote Tab Strip</span>
                        <span>No top crop</span>
                      </div>
                    )}
                    {effectiveCrop !== CROP_LARGE && (
                      <div className="px-4 py-1.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-[11px] font-mono text-slate-400">
                        <span>https://remote-session.internal/workspace</span>
                        <span className="text-slate-500">
                          {effectiveCrop === CROP_SMALL ? 'Title cropped (6.2%) · URL visible' : 'Full top bar visible'}
                        </span>
                      </div>
                    )}

                    <div className="p-6 flex flex-col justify-between flex-1">
                      <div className="flex items-center justify-between gap-4 border-b border-slate-700/60 pb-3 pt-4">
                        <div className="flex items-center gap-3">
                          <div className="h-3 w-36 rounded bg-slate-700" />
                          <div className="h-3 w-20 rounded bg-slate-800" />
                        </div>
                        <span className="text-xs font-mono text-emerald-400 tabular-nums">
                          {effectiveMode === 'fill'
                            ? '100vw · fill'
                            : effectiveMode === 'mid'
                              ? '85vw · balanced'
                              : '100vw · contain'}
                          {effectiveCrop === CROP_LARGE
                            ? ' · crop 8.3% (tabs+URL)'
                            : effectiveCrop === CROP_SMALL
                              ? ' · crop 6.2% (bar)'
                              : ' · crop off'}
                        </span>
                      </div>

                      <div className="space-y-3 my-auto max-w-xl">
                        <div className="text-base font-display font-semibold text-slate-100">
                          {effectiveMode === 'fill'
                            ? 'Fullscreen Fill Mode Active — Edge-to-Edge'
                            : effectiveMode === 'mid'
                              ? 'Fullscreen Balanced Mode Active — 85vw Centered'
                              : 'Fullscreen Fit Mode Active — Aspect Ratio Preserved'}
                        </div>
                        <p className="text-xs text-slate-400 leading-relaxed">
                          {effectiveCrop === CROP_LARGE
                            ? 'Top 8.3% cropped — both the Chrome tab strip and address bar are hidden off-screen.'
                            : effectiveCrop === CROP_SMALL
                              ? 'Top 6.2% cropped — Chromium title + address bar area is hidden cleanly.'
                              : 'Top crop is off — full remote frame height is displayed.'}
                        </p>
                        <div className="grid grid-cols-3 gap-3 pt-2">
                          <div className="h-14 rounded-lg bg-slate-800/80 border border-slate-700/60" />
                          <div className="h-14 rounded-lg bg-slate-800/80 border border-slate-700/60" />
                          <div className="h-14 rounded-lg bg-slate-800/80 border border-slate-700/60" />
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-xs font-mono text-slate-400 pt-3 border-t border-slate-800">
                        <span>Press Esc or Alt+Shift+F to exit</span>
                        <span className="text-emerald-400">Developed by Saranaeswar S</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {simState.enabled && remoteActive && (
                <button
                  ref={buttonRef}
                  type="button"
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  style={buttonStyle}
                  title="Drag to move · Click to toggle fullscreen"
                  className={`absolute z-30 inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold border shadow-lg touch-none select-none transition-colors ${
                    isDragging
                      ? 'cursor-grabbing opacity-90 bg-slate-800 border-emerald-400 text-white'
                      : isFullscreen
                        ? 'cursor-grab bg-emerald-900 border-emerald-400 text-white hover:bg-emerald-800'
                        : 'cursor-grab bg-slate-900 border-emerald-500/60 text-white hover:bg-slate-800 hover:border-emerald-400'
                  }`}
                >
                  <GripVertical className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  {isFullscreen ? (
                    <Minimize2 className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                  ) : (
                    <Maximize2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  )}
                  <span className="whitespace-nowrap">
                    {isFullscreen ? 'EXIT FULLSCREEN' : 'FULLSCREEN'}
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Right 4 cols: Live Interactive Popup Replica */}
        <div className="lg:col-span-4 flex flex-col items-center lg:items-stretch">
          <div className="w-full max-w-[368px] mx-auto rounded-xl border border-slate-800 bg-[#0f172a] p-3.5 shadow-xl">
            <div className="flex items-center gap-2.5 pb-2.5 border-b border-slate-800">
              <img
                src="/extension/icons/icon48.png"
                alt="Extension icon"
                width={26}
                height={26}
                className="rounded-md shrink-0"
              />
              <div className="min-w-0">
                <div className="text-sm font-bold text-white truncate">
                  Gemini Remote Fullscreen
                </div>
                <div className="text-[11px] text-slate-400 truncate">
                  {!remoteActive
                    ? 'Gemini open · waiting for remote browser'
                    : isFullscreen
                      ? 'Remote browser in fullscreen'
                      : 'Remote browser detected'}
                </div>
              </div>
            </div>

            <div className="space-y-2 py-2.5">
              {/* Enable Extension Switch */}
              <div className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-slate-800/80 border border-slate-700/70">
                <div>
                  <div className="text-xs font-semibold text-slate-100">Enable Extension</div>
                  <div className="text-[10.5px] text-slate-400">
                    Show draggable fullscreen button on Gemini
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={simState.enabled}
                  aria-label="Enable Extension"
                  onClick={() =>
                    setSimState((prev) => ({ ...prev, enabled: !prev.enabled }))
                  }
                  className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-emerald-400 ${
                    simState.enabled ? 'bg-emerald-500' : 'bg-slate-600'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow transition-transform duration-150 ${
                      simState.enabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Fullscreen Scaling */}
              <div className="p-2.5 rounded-lg bg-slate-800/80 border border-slate-700/70">
                <div className="text-xs font-semibold text-slate-100">Fullscreen Scaling</div>
                <div className="grid grid-cols-2 gap-1 mt-1.5 p-1 rounded-lg bg-slate-900 border border-slate-700/70">
                  <button
                    type="button"
                    onClick={() => {
                      setSimState((prev) => ({ ...prev, aspectMode: 'stretch' }));
                      setFsBarMode('fill');
                    }}
                    className={`px-2 py-1.5 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      simState.aspectMode === 'stretch'
                        ? 'bg-emerald-500 text-emerald-950'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Stretch (No Bars)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSimState((prev) => ({ ...prev, aspectMode: 'contain' }));
                      setFsBarMode('fit');
                    }}
                    className={`px-2 py-1.5 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      simState.aspectMode === 'contain'
                        ? 'bg-emerald-500 text-emerald-950'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Keep Aspect Ratio
                  </button>
                </div>
              </div>

              {/* Fullscreen Cleanup ON/OFF Buttons (All ON by default) */}
              <div className="p-2.5 rounded-lg bg-slate-800/80 border border-slate-700/70 space-y-2">
                <div>
                  <div className="text-xs font-semibold text-slate-100">Fullscreen Cleanup</div>
                  <div className="text-[10.5px] text-slate-400">
                    All enabled automatically; turn off anytime
                  </div>
                </div>

                <div className="pt-1.5 border-t border-slate-700/70 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-slate-200">
                    Crop Top URL &amp; Title Bar
                  </span>
                  <div className="inline-flex items-center gap-0.5 p-0.5 rounded-md bg-slate-900 border border-slate-700 shrink-0">
                    <button
                      type="button"
                      onClick={() => setSimState((prev) => ({ ...prev, cropTopBar: true }))}
                      className={`px-2 py-1 text-[10.5px] font-bold rounded transition-colors cursor-pointer ${
                        simState.cropTopBar
                          ? 'bg-emerald-500 text-emerald-950'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      ON
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSimState((prev) => ({ ...prev, cropTopBar: false }));
                        setFsBarMode(simState.aspectMode === 'contain' ? 'fit' : 'fill');
                        setFsCropAmount(simState.cropUrlBar ? CROP_SMALL : 0);
                      }}
                      className={`px-2 py-1 text-[10.5px] font-bold rounded transition-colors cursor-pointer ${
                        !simState.cropTopBar
                          ? 'bg-slate-600 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      OFF
                    </button>
                  </div>
                </div>

                <div className="pt-1.5 border-t border-slate-700/70 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-slate-200">
                    Crop FullScreen URL Inside FullScreen
                  </span>
                  <div className="inline-flex items-center gap-0.5 p-0.5 rounded-md bg-slate-900 border border-slate-700 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setSimState((prev) => ({ ...prev, cropUrlBar: true }));
                        setFsCropAmount((c) => (c === CROP_LARGE ? CROP_LARGE : CROP_SMALL));
                      }}
                      className={`px-2 py-1 text-[10.5px] font-bold rounded transition-colors cursor-pointer ${
                        simState.cropUrlBar
                          ? 'bg-emerald-500 text-emerald-950'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      ON
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSimState((prev) => ({ ...prev, cropUrlBar: false }));
                        setFsCropAmount(0);
                      }}
                      className={`px-2 py-1 text-[10.5px] font-bold rounded transition-colors cursor-pointer ${
                        !simState.cropUrlBar
                          ? 'bg-slate-600 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      OFF
                    </button>
                  </div>
                </div>

                <div className="pt-1.5 border-t border-slate-700/70 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-slate-200">
                    Hide &ldquo;Take control&rdquo; Icon
                  </span>
                  <div className="inline-flex items-center gap-0.5 p-0.5 rounded-md bg-slate-900 border border-slate-700 shrink-0">
                    <button
                      type="button"
                      onClick={() => setSimState((prev) => ({ ...prev, hideTakeControl: true }))}
                      className={`px-2 py-1 text-[10.5px] font-bold rounded transition-colors cursor-pointer ${
                        simState.hideTakeControl
                          ? 'bg-emerald-500 text-emerald-950'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      ON
                    </button>
                    <button
                      type="button"
                      onClick={() => setSimState((prev) => ({ ...prev, hideTakeControl: false }))}
                      className={`px-2 py-1 text-[10.5px] font-bold rounded transition-colors cursor-pointer ${
                        !simState.hideTakeControl
                          ? 'bg-slate-600 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      OFF
                    </button>
                  </div>
                </div>

                <div className="pt-1.5 border-t border-slate-700/70 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-slate-200">
                    Hide &lt; &gt; Navigation Arrows
                  </span>
                  <div className="inline-flex items-center gap-0.5 p-0.5 rounded-md bg-slate-900 border border-slate-700 shrink-0">
                    <button
                      type="button"
                      onClick={() => setSimState((prev) => ({ ...prev, hideArrows: true }))}
                      className={`px-2 py-1 text-[10.5px] font-bold rounded transition-colors cursor-pointer ${
                        simState.hideArrows
                          ? 'bg-emerald-500 text-emerald-950'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      ON
                    </button>
                    <button
                      type="button"
                      onClick={() => setSimState((prev) => ({ ...prev, hideArrows: false }))}
                      className={`px-2 py-1 text-[10.5px] font-bold rounded transition-colors cursor-pointer ${
                        !simState.hideArrows
                          ? 'bg-slate-600 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      OFF
                    </button>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="space-y-1.5 pt-0.5">
                <button
                  type="button"
                  disabled={!simState.enabled || !remoteActive}
                  onClick={toggleFullscreen}
                  className="w-full py-2 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 disabled:cursor-not-allowed text-emerald-950 text-xs font-semibold transition-colors cursor-pointer"
                >
                  {isFullscreen ? 'Exit Fullscreen' : 'Toggle Fullscreen'}
                </button>

                <button
                  type="button"
                  onClick={resetPosition}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{resetFeedback ? 'Position Reset' : 'Reset Button Position'}</span>
                </button>
              </div>

              {/* Shortcut Row */}
              <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-950/70 border border-slate-800">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-slate-400">Shortcut</span>
                  <kbd className="px-1.5 py-0.5 text-[11px] font-mono font-semibold bg-slate-800 border border-slate-700 rounded text-slate-200">
                    Alt+Shift+F
                  </kbd>
                </div>
                <button
                  type="button"
                  onClick={copyShortcutUrl}
                  className="text-[11px] font-semibold text-emerald-400 hover:underline cursor-pointer"
                >
                  {shortcutFeedback ? 'Copied URL' : 'Customize'}
                </button>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-800 text-center text-[11px]">
              <motion.span
                animate={{ opacity: [0.65, 1, 0.65] }}
                transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
                className="font-medium text-emerald-400"
              >
                Developed by Saranaeswar S
              </motion.span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
