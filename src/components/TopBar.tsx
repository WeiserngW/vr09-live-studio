import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  Clock,
  LayoutGrid,
  Layers,
  ListMusic,
  Lock,
  Minus,
  Plus,
  Radio,
  Search,
  Sliders,
  SlidersHorizontal,
  Sparkles,
  Terminal,
  Unlock,
} from 'lucide-react';
import { useWakeLock } from '../hooks/useWakeLock';
import { useStudioStore } from '../store/useStudioStore';

export type StudioView =
  | 'master'
  | 'multi-layer'
  | 'tone-finder'
  | 'deep-edit'
  | 'setlist';

export interface TopBarProps {
  activeView: StudioView;
  onChangeView: (view: StudioView) => void;
  onOpenMidiSetup: () => void;
  midiMonitorOpen: boolean;
  onToggleMidiMonitor: () => void;
  aiAssistantOpen?: boolean;
  onToggleAiAssistant?: () => void;
}

const VIEW_TABS: ReadonlyArray<{
  id: StudioView;
  label: string;
  shortLabel: string;
  icon: typeof LayoutGrid;
}> = [
  { id: 'master', label: 'Master Panel', shortLabel: 'Master', icon: LayoutGrid },
  { id: 'multi-layer', label: 'Multi-Layer', shortLabel: 'Layers', icon: Layers },
  { id: 'tone-finder', label: 'Tone Finder', shortLabel: 'Tones', icon: Search },
  { id: 'deep-edit', label: 'Deep Edit', shortLabel: 'Edit', icon: Sliders },
  { id: 'setlist', label: 'Setlist', shortLabel: 'Setlist', icon: ListMusic },
];

export function TopBar({
  activeView,
  onChangeView,
  onOpenMidiSetup,
  midiMonitorOpen,
  onToggleMidiMonitor,
  aiAssistantOpen = false,
  onToggleAiAssistant,
}: TopBarProps) {
  const wakeLock = useWakeLock(true);

  const midiStatus = useStudioStore((s) => s.midiStatus);
  const demoMode = useStudioStore((s) => s.demoMode);
  const midiLog = useStudioStore((s) => s.midiLog);
  const activeMode = useStudioStore((s) => s.activeMode);
  const localControlOn = useStudioStore((s) => s.localControlOn);
  const globalTranspose = useStudioStore((s) => s.globalTranspose);
  const setGlobalTranspose = useStudioStore((s) => s.setGlobalTranspose);
  const transposeLocked = useStudioStore((s) => s.settings.transposeLocked);
  const updateSettings = useStudioStore((s) => s.updateSettings);
  const bpm = useStudioStore((s) => s.bpm);
  const midiClockRunning = useStudioStore((s) => s.midiClockRunning);
  const tapTempo = useStudioStore((s) => s.tapTempo);
  const toggleMidiClock = useStudioStore((s) => s.toggleMidiClock);
  const panic = useStudioStore((s) => s.panic);

  const [txPulse, setTxPulse] = useState(false);
  const [rxPulse, setRxPulse] = useState(false);
  const [panicFlash, setPanicFlash] = useState(false);
  const lastLogIdRef = useRef<string | null>(null);
  const txTimerRef = useRef<number | null>(null);
  const rxTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (txTimerRef.current !== null) {
        window.clearTimeout(txTimerRef.current);
      }
      if (rxTimerRef.current !== null) {
        window.clearTimeout(rxTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const latest = midiLog[midiLog.length - 1];
    if (!latest || latest.id === lastLogIdRef.current) return;
    lastLogIdRef.current = latest.id;

    if (latest.direction === 'tx') {
      setTxPulse(true);
      if (txTimerRef.current !== null) {
        window.clearTimeout(txTimerRef.current);
      }
      txTimerRef.current = window.setTimeout(() => {
        txTimerRef.current = null;
        setTxPulse(false);
      }, 140);
    } else {
      setRxPulse(true);
      if (rxTimerRef.current !== null) {
        window.clearTimeout(rxTimerRef.current);
      }
      rxTimerRef.current = window.setTimeout(() => {
        rxTimerRef.current = null;
        setRxPulse(false);
      }, 140);
    }
  }, [midiLog]);

  const handlePanic = () => {
    panic();
    setPanicFlash(true);
    window.setTimeout(() => setPanicFlash(false), 320);
  };

  const statusMeta = (() => {
    if (midiStatus === 'connected') {
      return {
        label: 'MIDI ON',
        dotClass: 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.85)]',
        borderClass: 'border-emerald-500/40',
      };
    }
    if (demoMode || midiStatus === 'demo') {
      return {
        label: 'DEMO',
        dotClass: 'bg-[var(--vr-amber)] shadow-[0_0_8px_rgba(245,158,11,0.8)]',
        borderClass: 'border-[var(--vr-amber)]/45',
      };
    }
    if (midiStatus === 'unsupported' || midiStatus === 'error') {
      return {
        label: 'NO MIDI',
        dotClass: 'bg-[var(--vr-red)]',
        borderClass: 'border-[var(--vr-red)]/50',
      };
    }
    return {
      label: 'OFFLINE',
      dotClass: 'bg-zinc-500',
      borderClass: 'border-[var(--vr-border)]',
    };
  })();

  const modeLabel =
    activeMode === 'registration'
      ? `Registration • Local ${localControlOn ? 'ON' : 'OFF'}`
      : `Multi-Layer • Local ${localControlOn ? 'ON' : 'OFF'}`;

  const doubleTriggerRisk = activeMode === 'multilayer' && localControlOn;
  const transposeActive = globalTranspose !== 0;
  const transposeDisplay =
    globalTranspose > 0 ? `+${globalTranspose}` : String(globalTranspose);

  return (
    <header className="shrink-0 z-30 border-b border-[var(--vr-border)] bg-[var(--vr-panel)]/95 backdrop-blur-md">
      {/* Primary Safety & Status Row */}
      <div className="px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-1.5">
        {/* Left: Brand + MIDI Status + TX/RX LEDs + Mode Badge */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="hidden xl:flex items-center gap-2 pr-1">
            <SlidersHorizontal
              className="h-4 w-4 text-[var(--vr-red)] shrink-0"
              aria-hidden="true"
            />
            <span className="text-xs font-bold tracking-wider uppercase text-[var(--vr-text)]">
              VR-09 Studio
            </span>
          </div>

          <button
            type="button"
            onClick={onOpenMidiSetup}
            title={
              wakeLock.active
                ? 'MIDI Setup (Screen Wake Lock Active)'
                : 'Open MIDI Setup & Test Keyboard'
            }
            className={`min-h-[44px] px-3 rounded-lg border bg-[var(--vr-bg)] hover:bg-[var(--vr-panel-elevated)] transition-colors flex items-center gap-2.5 cursor-pointer ${statusMeta.borderClass}`}
          >
            <span
              className={`h-2.5 w-2.5 rounded-full shrink-0 ${statusMeta.dotClass}`}
              aria-hidden="true"
            />
            <span className="text-xs font-bold tracking-wide text-[var(--vr-text)]">
              {statusMeta.label}
            </span>

            {/* Live TX / RX Pulse LEDs */}
            <span className="flex items-center gap-1.5 border-l border-[var(--vr-border)] pl-2 text-[10px] font-mono text-[var(--vr-muted)]">
              <span className="flex items-center gap-1">
                <span
                  className={`h-2 w-2 rounded-full transition-all duration-75 ${
                    txPulse
                      ? 'bg-[var(--vr-red)] shadow-[0_0_8px_var(--vr-red)]'
                      : 'bg-zinc-700'
                  }`}
                  aria-hidden="true"
                />
                TX
              </span>
              <span className="flex items-center gap-1">
                <span
                  className={`h-2 w-2 rounded-full transition-all duration-75 ${
                    rxPulse
                      ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]'
                      : 'bg-zinc-700'
                  }`}
                  aria-hidden="true"
                />
                RX
              </span>
            </span>
          </button>

          {/* Mode & Local Control Badge */}
          <button
            type="button"
            onClick={onOpenMidiSetup}
            className={`min-h-[44px] px-3 rounded-lg border text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
              doubleTriggerRisk
                ? 'border-[var(--vr-amber)] bg-[var(--vr-amber)]/15 text-[var(--vr-amber)]'
                : activeMode === 'multilayer'
                  ? 'border-sky-500/40 bg-sky-500/10 text-sky-200'
                  : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
            }`}
            title={
              doubleTriggerRisk
                ? 'Warning: Local Control is ON during Multi-Layer mode (may double-trigger)'
                : 'Current VR-09 operating mode and Local Control state'
            }
          >
            <Radio className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="whitespace-nowrap">{modeLabel}</span>
          </button>
        </div>

        {/* Right: Quick Transpose + Tap Tempo + Clock + Monitor + PANIC */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Quick Transpose (- / 0 / +) with Amber warning when != 0 */}
          <div
            className={`flex items-center rounded-lg border overflow-hidden transition-colors ${
              transposeActive
                ? 'border-[var(--vr-amber)] bg-[var(--vr-amber)]/15 shadow-[0_0_12px_rgba(245,158,11,0.25)]'
                : 'border-[var(--vr-border)] bg-[var(--vr-bg)]'
            }`}
            role="group"
            aria-label="Global Transpose"
          >
            <button
              type="button"
              onClick={() => setGlobalTranspose(globalTranspose - 1)}
              aria-label="Transpose down 1 semitone"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[var(--vr-text)] hover:bg-white/10 active:bg-white/15 cursor-pointer"
            >
              <Minus className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setGlobalTranspose(0)}
              title="Tap to reset transpose to 0"
              aria-label={`Global transpose ${transposeDisplay} semitones. Click to reset to 0.`}
              className={`min-h-[44px] min-w-[56px] px-2 flex flex-col items-center justify-center border-x cursor-pointer ${
                transposeActive
                  ? 'border-[var(--vr-amber)]/50 text-[var(--vr-amber)]'
                  : 'border-[var(--vr-border)] text-[var(--vr-muted)] hover:text-[var(--vr-text)]'
              }`}
            >
              <span className="text-[9px] font-bold uppercase tracking-wider leading-none">
                {transposeActive ? 'TRANS!' : 'TRANS'}
              </span>
              <span
                className={`text-sm font-mono font-bold tabular-nums leading-tight ${
                  transposeActive ? 'text-[var(--vr-amber)]' : 'text-[var(--vr-text)]'
                }`}
              >
                {transposeDisplay}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setGlobalTranspose(globalTranspose + 1)}
              aria-label="Transpose up 1 semitone"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[var(--vr-text)] hover:bg-white/10 active:bg-white/15 cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => updateSettings({ transposeLocked: !transposeLocked })}
              aria-pressed={transposeLocked}
              title={
                transposeLocked
                  ? 'Transpose LOCKED across preset switches (click to auto-reset on preset change)'
                  : 'Transpose AUTO-RESETS to 0 on preset switch (click to lock across presets)'
              }
              aria-label={transposeLocked ? 'Transpose locked across presets' : 'Transpose resets on preset switch'}
              className={`min-h-[44px] min-w-[40px] border-l flex items-center justify-center transition-colors cursor-pointer ${
                transposeLocked
                  ? 'border-[var(--vr-border)] bg-[var(--vr-amber)]/15 text-[var(--vr-amber)]'
                  : 'border-[var(--vr-border)] text-[var(--vr-muted)] hover:text-white'
              }`}
            >
              {transposeLocked ? (
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          </div>

          {/* TAP Tempo + MIDI Clock Toggle */}
          <div className="flex items-center rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)] overflow-hidden">
            <button
              type="button"
              onClick={() => tapTempo()}
              className="min-h-[48px] px-3.5 flex items-center gap-2 hover:bg-white/10 active:bg-[var(--vr-amber)]/20 transition-colors cursor-pointer"
              aria-label={`Tap tempo, current BPM ${bpm}`}
            >
              <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--vr-text)]">
                TAP
              </span>
              <span className="lcd-readout text-base font-bold tabular-nums">{bpm}</span>
            </button>

            <button
              type="button"
              onClick={toggleMidiClock}
              aria-pressed={midiClockRunning}
              aria-label={midiClockRunning ? 'Stop MIDI Clock' : 'Start MIDI Clock'}
              title={midiClockRunning ? 'MIDI Clock Running (Click to Stop)' : 'Start MIDI Clock'}
              className={`min-h-[48px] min-w-[44px] px-2.5 border-l border-[var(--vr-border)] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                midiClockRunning
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'text-[var(--vr-muted)] hover:text-[var(--vr-text)] hover:bg-white/5'
              }`}
            >
              <span className="flex items-center gap-1">
                <span
                  className={`h-2 w-2 rounded-full ${
                    midiClockRunning
                      ? 'bg-emerald-400 animate-pulse shadow-[0_0_8px_rgba(52,211,153,0.9)]'
                      : 'bg-zinc-600'
                  }`}
                  aria-hidden="true"
                />
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <span className="text-[9px] font-bold uppercase tracking-wider">
                {midiClockRunning ? 'CLK ON' : 'CLK'}
              </span>
            </button>
          </div>

          {/* AI Sound Assistant Drawer Toggle */}
          {onToggleAiAssistant && (
            <button
              type="button"
              onClick={onToggleAiAssistant}
              aria-pressed={aiAssistantOpen}
              aria-label="Toggle AI Sound Assistant"
              className={`min-h-[48px] min-w-[48px] px-3 rounded-lg border flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                aiAssistantOpen
                  ? 'border-[var(--vr-amber)] bg-[var(--vr-amber)]/15 text-[var(--vr-amber)]'
                  : 'border-[var(--vr-border)] bg-[var(--vr-bg)] text-[var(--vr-muted)] hover:text-[var(--vr-text)] hover:border-zinc-500'
              }`}
            >
              <Sparkles className="h-4 w-4 shrink-0 text-[var(--vr-amber)]" aria-hidden="true" />
              <span className="hidden md:inline">AI</span>
            </button>
          )}

          {/* MIDI Monitor Drawer Toggle */}
          <button
            type="button"
            onClick={onToggleMidiMonitor}
            aria-pressed={midiMonitorOpen}
            aria-label="Toggle MIDI Monitor Drawer"
            className={`min-h-[48px] min-w-[48px] px-3 rounded-lg border flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              midiMonitorOpen
                ? 'border-[var(--vr-amber)] bg-[var(--vr-amber)]/15 text-[var(--vr-amber)]'
                : 'border-[var(--vr-border)] bg-[var(--vr-bg)] text-[var(--vr-muted)] hover:text-[var(--vr-text)] hover:border-zinc-500'
            }`}
          >
            <Terminal className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="hidden md:inline">Monitor</span>
          </button>

          {/* Always-Visible Red PANIC Button */}
          <button
            type="button"
            onClick={handlePanic}
            aria-label="MIDI Panic: All Notes Off on all 16 channels"
            className={`min-h-[48px] px-4 rounded-lg border-2 font-extrabold text-xs tracking-wider uppercase flex items-center gap-1.5 transition-all cursor-pointer ${
              panicFlash
                ? 'bg-white text-[var(--vr-red)] border-white scale-95'
                : 'bg-[var(--vr-red)] hover:bg-[#f02e36] active:scale-95 text-white border-red-400/70 shadow-[0_0_16px_rgba(227,38,46,0.45)]'
            }`}
          >
            <AlertOctagon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>PANIC</span>
          </button>
        </div>
      </div>

      {/* View Navigation Tabs Row */}
      <nav
        aria-label="Studio Views"
        className="px-2.5 pb-1.5 flex items-center gap-1.5 overflow-x-auto"
      >
        {VIEW_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeView === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChangeView(tab.id)}
              aria-current={active ? 'page' : undefined}
              className={`min-h-[44px] px-3.5 rounded-lg border text-xs sm:text-sm font-semibold flex items-center gap-2 whitespace-nowrap transition-all cursor-pointer ${
                active
                  ? 'border-[var(--vr-red)] bg-[var(--vr-red)]/15 text-white shadow-[inset_0_-2px_0_var(--vr-red)]'
                  : 'border-[var(--vr-border)] bg-[var(--vr-bg)] text-[var(--vr-muted)] hover:text-[var(--vr-text)] hover:border-zinc-500'
              }`}
            >
              <Icon
                className={`h-4 w-4 shrink-0 ${active ? 'text-[var(--vr-red)]' : ''}`}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">{tab.label}</span>
              <span className="sm:hidden">{tab.shortLabel}</span>
            </button>
          );
        })}

        {wakeLock.active && (
          <div className="ml-auto hidden lg:flex items-center gap-1.5 text-[11px] text-emerald-400/90 px-2">
            <Activity className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Screen Awake</span>
          </div>
        )}
      </nav>
    </header>
  );
}
