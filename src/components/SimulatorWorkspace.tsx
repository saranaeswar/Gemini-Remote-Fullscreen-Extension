import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { GripVertical, Maximize2, Minimize2, Monitor, RotateCcw } from 'lucide-react';
import type { AspectMode, ButtonPosition } from '../types/extension';

const STORAGE_KEY = 'brocode_gemini_fs_sim_v2';

const PRESET_COLORS = [
  { label: 'Slate', hex: '#0f172a' },
  { label: 'Emerald', hex: '#065f46' },
  { label: 'Blue', hex: '#1d4ed8' },
  { label: 'Violet', hex: '#7c3aed' },
  { label: 'Black', hex: '#000000' }
];

interface SimState {
  enabled: boolean;
  autoFullscreen: boolean;
  aspectMode: AspectMode;
  buttonPos: ButtonPosition | null;
  buttonColor: string;
  buttonOpacity: number;
  buttonRadius: number;
}

const DEFAULT_SIM_STATE: SimState = {
  enabled: true,
  autoFullscreen: false,
  aspectMode: 'stretch',
  buttonPos: null,
  buttonColor: '#0f172a',
  buttonOpacity: 100,
  buttonRadius: 10
};

function isLightHexColor(hex: string): boolean {
  const clean = hex.replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.62;
}

export const SimulatorWorkspace: React.FC = () => {
  const [simState, setSimState] = useState<SimState>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<SimState>;
        return {
          enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
          autoFullscreen:
            typeof parsed.autoFullscreen === 'boolean' ? parsed.autoFullscreen : false,
          aspectMode: parsed.aspectMode === 'contain' ? 'contain' : 'stretch',
          buttonPos:
            parsed.buttonPos &&
            typeof parsed.buttonPos.left === 'number' &&
            typeof parsed.buttonPos.top === 'number'
              ? parsed.buttonPos
              : null,
          buttonColor:
            typeof parsed.buttonColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(parsed.buttonColor)
              ? parsed.buttonColor
              : DEFAULT_SIM_STATE.buttonColor,
          buttonOpacity:
            typeof parsed.buttonOpacity === 'number'
              ? Math.min(100, Math.max(25, parsed.buttonOpacity))
              : DEFAULT_SIM_STATE.buttonOpacity,
          buttonRadius:
            typeof parsed.buttonRadius === 'number'
              ? Math.min(24, Math.max(0, parsed.buttonRadius))
              : DEFAULT_SIM_STATE.buttonRadius
        };
      }
    } catch {
      // Ignore storage errors
    }
    return DEFAULT_SIM_STATE;
  });

  const [remoteActive, setRemoteActive] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [resetFeedback, setResetFeedback] = useState(false);
  const [shortcutFeedback, setShortcutFeedback] = useState(false);

  const viewportRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const prevRemoteActiveRef = useRef(remoteActive);
  const dragMeta = useRef({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    originLeft: 0,
    originTop: 0
  });

  // Persist simulated chrome.storage state to localStorage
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

  // Turn off fullscreen if extension disabled or remote browser closed;
  // Auto-enter fullscreen when remote browser newly appears and autoFullscreen is enabled
  useEffect(() => {
    if (!simState.enabled || !remoteActive) {
      setIsFullscreen(false);
    } else if (
      simState.autoFullscreen &&
      !prevRemoteActiveRef.current &&
      remoteActive
    ) {
      setIsFullscreen(true);
    }
    prevRemoteActiveRef.current = remoteActive;
  }, [simState.enabled, simState.autoFullscreen, remoteActive]);

  // Simulate Alt+Shift+F keyboard command & Escape exit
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

  const resetStyle = () => {
    setSimState((prev) => ({
      ...prev,
      buttonColor: DEFAULT_SIM_STATE.buttonColor,
      buttonOpacity: DEFAULT_SIM_STATE.buttonOpacity,
      buttonRadius: DEFAULT_SIM_STATE.buttonRadius
    }));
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

  const lightButton = isLightHexColor(simState.buttonColor);

  const buttonStyle: React.CSSProperties = {
    ...(simState.buttonPos
      ? {
          left: `${simState.buttonPos.left}px`,
          top: `${simState.buttonPos.top}px`,
          transform: 'none'
        }
      : {
          left: '50%',
          top: '12px',
          transform: 'translateX(-50%)'
        }),
    backgroundColor: simState.buttonColor,
    color: lightButton ? '#0f172a' : '#ffffff',
    opacity: simState.buttonOpacity / 100,
    borderRadius: `${simState.buttonRadius}px`
  };

  return (
    <section id="simulator" className="py-12 border-t border-slate-800/80">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-50">
            01. Interactive Extension Simulator
          </h2>
          <p className="mt-1.5 text-sm text-slate-400 max-w-2xl">
            Test auto-fullscreen detection, drag the floating button, customize its color, opacity, and corner radius, and switch scaling modes. Press <kbd className="px-1.5 py-0.5 text-xs bg-slate-800 border border-slate-700 rounded text-slate-200">Alt+Shift+F</kbd> to toggle.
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
            {/* Simulated Browser Address Chrome */}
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

            {/* Viewport Frame */}
            <div
              ref={viewportRef}
              className="relative w-full h-[490px] bg-black overflow-hidden select-none"
            >
              {/* Simulated Gemini Chat Background when not fullscreen */}
              {!isFullscreen && (
                <div className="absolute inset-0 bg-[#131314] flex flex-col items-center justify-center p-6">
                  {remoteActive ? (
                    <div className="w-full max-w-xl border border-slate-700/70 rounded-xl bg-black overflow-hidden">
                      <div className="flex items-center justify-between px-3 py-2 bg-[#1e1f20] border-b border-slate-800 text-xs text-slate-300">
                        <span>Gemini Remote Browser</span>
                        <span className="text-slate-500 font-mono">1280 × 800 stream</span>
                      </div>
                      {/* Letterboxed preview inside regular chat card */}
                      <div className="relative h-64 bg-black flex items-center justify-center">
                        <div className="w-4/5 h-full bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950 border-x border-slate-800 flex flex-col justify-between p-4">
                          <div className="flex items-center gap-2">
                            <div className="h-2.5 w-28 rounded bg-slate-700" />
                            <div className="h-2.5 w-16 rounded bg-slate-800 ml-auto" />
                          </div>
                          <div className="space-y-2.5 my-auto">
                            <div className="h-4 w-2/3 rounded bg-emerald-500/20 border border-emerald-500/30" />
                            <div className="h-3 w-full rounded bg-slate-800" />
                            <div className="h-3 w-5/6 rounded bg-slate-800" />
                          </div>
                          <div className="text-[11px] font-mono text-slate-400">
                            Black side bars visible before fullscreen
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
                        {simState.autoFullscreen
                          ? 'Auto-Fullscreen is ON: click Simulate Remote Browser Active to trigger fullscreen immediately on detection.'
                          : 'MutationObserver automatically hides the floating button until Gemini opens a remote browser session.'}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Simulated Fullscreen State */}
              {isFullscreen && remoteActive && (
                <div className="absolute inset-0 bg-black flex items-center justify-center">
                  <div
                    className={
                      simState.aspectMode === 'stretch'
                        ? 'w-full h-full bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950 flex flex-col justify-between p-6 transition-all duration-200'
                        : 'h-full aspect-[4/3] max-w-full bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950 border-x border-slate-800 flex flex-col justify-between p-6 transition-all duration-200'
                    }
                  >
                    <div className="flex items-center justify-between gap-4 border-b border-slate-700/60 pb-3">
                      <div className="flex items-center gap-3">
                        <div className="h-3 w-36 rounded bg-slate-700" />
                        <div className="h-3 w-20 rounded bg-slate-800" />
                      </div>
                      <span className="text-xs font-mono text-emerald-400">
                        {simState.aspectMode === 'stretch'
                          ? 'object-fit: fill · 100vw × 100vh'
                          : 'object-fit: contain · aspect preserved'}
                      </span>
                    </div>

                    <div className="space-y-3 my-auto max-w-xl">
                      <div className="text-base font-display font-semibold text-slate-100">
                        {simState.aspectMode === 'stretch'
                          ? 'Fullscreen Stretch Mode Active — Side Bars Removed'
                          : 'Fullscreen Keep Aspect Ratio Active — Original Proportions Preserved'}
                      </div>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        {simState.aspectMode === 'stretch'
                          ? 'The vnc-viewer canvas stretches edge-to-edge across the entire viewport to eliminate black letterbox bars.'
                          : 'The vnc-viewer canvas scales up cleanly without distortion, keeping black bars on narrow or wide displays.'}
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
              )}

              {/* Draggable Floating Extension Button */}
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
                  className={`absolute z-30 inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold border shadow-lg touch-none select-none transition-shadow ${
                    isDragging
                      ? 'cursor-grabbing border-emerald-400'
                      : isFullscreen
                        ? 'cursor-grab border-emerald-400'
                        : 'cursor-grab border-emerald-500/60 hover:border-emerald-400'
                  }`}
                >
                  <GripVertical className="w-3.5 h-3.5 opacity-65 shrink-0" />
                  {isFullscreen ? (
                    <Minimize2
                      className={`w-3.5 h-3.5 shrink-0 ${
                        lightButton ? 'text-emerald-700' : 'text-emerald-300'
                      }`}
                    />
                  ) : (
                    <Maximize2
                      className={`w-3.5 h-3.5 shrink-0 ${
                        lightButton ? 'text-emerald-700' : 'text-emerald-400'
                      }`}
                    />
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
          <div className="w-full max-w-[348px] mx-auto rounded-xl border border-slate-800 bg-[#0f172a] p-4 shadow-xl">
            <div className="flex items-center gap-2.5 pb-3 border-b border-slate-800">
              <img
                src="/extension/icons/icon48.png"
                alt="Extension icon"
                width={28}
                height={28}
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

            <div className="space-y-2.5 py-3">
              {/* On / Off & Auto-Fullscreen Switches */}
              <div className="p-3 rounded-lg bg-slate-800/80 border border-slate-700/70 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-slate-100">Enable Extension</div>
                    <div className="text-[11px] text-slate-400">
                      Show draggable button on Gemini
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

                <div className="pt-2.5 border-t border-slate-700/70 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-slate-100">
                      Auto-Fullscreen on Detect
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Expand automatically when opened
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={simState.autoFullscreen}
                    aria-label="Auto-Fullscreen on Detect"
                    onClick={() =>
                      setSimState((prev) => {
                        const next = !prev.autoFullscreen;
                        if (next && prev.enabled && remoteActive) {
                          setIsFullscreen(true);
                        }
                        return { ...prev, autoFullscreen: next };
                      })
                    }
                    className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-emerald-400 ${
                      simState.autoFullscreen ? 'bg-emerald-500' : 'bg-slate-600'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow transition-transform duration-150 ${
                        simState.autoFullscreen ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              </div>

              {/* Stretch vs Keep Aspect Ratio */}
              <div className="p-3 rounded-lg bg-slate-800/80 border border-slate-700/70">
                <div className="text-xs font-semibold text-slate-100">Fullscreen Scaling</div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Choose how the remote browser fills your screen
                </div>
                <div className="grid grid-cols-2 gap-1 mt-2 p-1 rounded-lg bg-slate-900 border border-slate-700/70">
                  <button
                    type="button"
                    onClick={() =>
                      setSimState((prev) => ({ ...prev, aspectMode: 'stretch' }))
                    }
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
                    onClick={() =>
                      setSimState((prev) => ({ ...prev, aspectMode: 'contain' }))
                    }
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

              {/* Button Appearance Customization */}
              <div className="p-3 rounded-lg bg-slate-800/80 border border-slate-700/70 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-slate-100">
                      Button Appearance
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Color, opacity, and corner radius
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={resetStyle}
                    className="text-[11px] font-semibold text-emerald-400 hover:underline cursor-pointer"
                  >
                    Reset
                  </button>
                </div>

                <div className="pt-2 border-t border-slate-700/70 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11.5px] font-medium text-slate-300">Color</span>
                    <div className="flex items-center gap-1.5">
                      {PRESET_COLORS.map((preset) => (
                        <button
                          key={preset.hex}
                          type="button"
                          aria-label={preset.label}
                          onClick={() =>
                            setSimState((prev) => ({ ...prev, buttonColor: preset.hex }))
                          }
                          style={{ backgroundColor: preset.hex }}
                          className={`w-4.5 h-4.5 rounded border cursor-pointer transition-transform hover:scale-110 ${
                            simState.buttonColor.toLowerCase() === preset.hex
                              ? 'border-2 border-emerald-400'
                              : 'border-white/25'
                          }`}
                        />
                      ))}
                      <input
                        type="color"
                        aria-label="Custom button color"
                        value={simState.buttonColor}
                        onChange={(e) =>
                          setSimState((prev) => ({ ...prev, buttonColor: e.target.value }))
                        }
                        className="w-6 h-5 p-0 border border-slate-600 rounded bg-transparent cursor-pointer"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-medium text-slate-300">Opacity</span>
                      <span className="font-mono text-slate-200 tabular-nums">
                        {simState.buttonOpacity}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={25}
                      max={100}
                      step={5}
                      value={simState.buttonOpacity}
                      onChange={(e) =>
                        setSimState((prev) => ({
                          ...prev,
                          buttonOpacity: Number(e.target.value)
                        }))
                      }
                      className="w-full accent-emerald-500 cursor-pointer"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-medium text-slate-300">Corner Radius</span>
                      <span className="font-mono text-slate-200 tabular-nums">
                        {simState.buttonRadius}px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={24}
                      step={1}
                      value={simState.buttonRadius}
                      onChange={(e) =>
                        setSimState((prev) => ({
                          ...prev,
                          buttonRadius: Number(e.target.value)
                        }))
                      }
                      className="w-full accent-emerald-500 cursor-pointer"
                    />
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
              <div className="flex items-center justify-between px-2.5 py-2 rounded-lg bg-slate-950/70 border border-slate-800">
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

            <div className="pt-2.5 border-t border-slate-800 text-center text-[11px]">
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
