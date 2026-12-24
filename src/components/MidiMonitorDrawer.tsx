import { useEffect, useMemo, useState } from 'react';
import { Crosshair, Keyboard, Send, Terminal, Trash2, X } from 'lucide-react';
import { buildDT1, parseRolandSysEx } from '../midi/rolandSysex';
import type { MidiLogType, ParsedSysEx } from '../midi/types';
import { useStudioStore } from '../store/useStudioStore';

export interface MidiMonitorDrawerProps {
  open: boolean;
  onClose: () => void;
  onOpenTestKeyboard: () => void;
}

type FilterOption = 'all' | MidiLogType;

const FILTER_PILLS: ReadonlyArray<{ id: FilterOption; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'sysex', label: 'SysEx' },
  { id: 'note', label: 'Note' },
  { id: 'cc', label: 'CC' },
  { id: 'pc', label: 'PC' },
];

function formatTimestamp(ts: number): string {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  const ms = String(d.getMilliseconds()).padStart(3, '0');
  return `${hh}:${mm}:${ss}.${ms}`;
}

function parseHexToBytes(hex: string): Uint8Array {
  const tokens = hex
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return new Uint8Array(tokens.map((t) => parseInt(t, 16) & 0xff));
}

function toHex(bytes: number[]): string {
  return bytes.map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');
}

export function MidiMonitorDrawer({
  open,
  onClose,
  onOpenTestKeyboard,
}: MidiMonitorDrawerProps) {
  const midiLog = useStudioStore((s) => s.midiLog);
  const clearMidiLog = useStudioStore((s) => s.clearMidiLog);
  const sendRawSysEx = useStudioStore((s) => s.sendRawSysEx);
  const deviceId = useStudioStore((s) => s.settings.deviceId);

  const [filter, setFilter] = useState<FilterOption>('all');
  const [captureEnabled, setCaptureEnabled] = useState(false);
  const [captured, setCaptured] = useState<ParsedSysEx | null>(null);
  const [testValue, setTestValue] = useState(64);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  // SysEx Learn / Capture: inspect newest SysEx entry when capture mode is armed
  useEffect(() => {
    if (!captureEnabled) return;
    for (let i = midiLog.length - 1; i >= 0; i--) {
      const entry = midiLog[i];
      if (entry.type !== 'sysex') continue;
      const parsed = parseRolandSysEx(parseHexToBytes(entry.hex));
      if (parsed) {
        setCaptured(parsed);
        if (parsed.data.length > 0) {
          setTestValue(parsed.data[0]);
        }
        break;
      }
    }
  }, [captureEnabled, midiLog]);

  const filteredEntries = useMemo(() => {
    const base =
      filter === 'all' ? midiLog : midiLog.filter((entry) => entry.type === filter);
    return [...base].reverse();
  }, [filter, midiLog]);

  if (!open) return null;

  const handleSendCapturedTest = () => {
    if (!captured) return;
    const packet = buildDT1(
      captured.model,
      captured.address,
      [Math.max(0, Math.min(127, testValue))],
      deviceId,
    );
    sendRawSysEx(packet);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="MIDI Monitor Drawer"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg h-full bg-[var(--vr-panel)] border-l border-[var(--vr-border)] flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-[var(--vr-border)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Terminal className="h-4 w-4 text-[var(--vr-amber)]" aria-hidden="true" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--vr-text)]">
              MIDI Monitor
            </h2>
            <span className="rounded bg-black/75 border border-[var(--vr-border)] px-2 py-0.5 text-xs lcd-readout tabular-nums">
              {filteredEntries.length}
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close MIDI Monitor"
            className="min-h-[44px] min-w-[44px] rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)] hover:border-zinc-500 flex items-center justify-center text-[var(--vr-muted)] hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Filter Pills + Actions */}
        <div className="px-4 py-2.5 border-b border-[var(--vr-border)] flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {FILTER_PILLS.map((pill) => {
              const active = filter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setFilter(pill.id)}
                  aria-pressed={active}
                  className={`min-h-[40px] px-2.5 rounded-lg border text-xs font-bold transition-colors cursor-pointer ${
                    active
                      ? 'border-[var(--vr-amber)] bg-[var(--vr-amber)]/15 text-[var(--vr-amber)]'
                      : 'border-[var(--vr-border)] bg-[var(--vr-bg)] text-[var(--vr-muted)] hover:text-white'
                  }`}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCaptureEnabled((v) => !v)}
              aria-pressed={captureEnabled}
              className={`min-h-[40px] px-2.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                captureEnabled
                  ? 'border-[var(--vr-red)] bg-[var(--vr-red)]/20 text-white animate-pulse'
                  : 'border-[var(--vr-amber)]/50 bg-[var(--vr-amber)]/10 text-[var(--vr-amber)]'
              }`}
            >
              <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{captureEnabled ? 'Capturing...' : 'SysEx Learn'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenTestKeyboard();
              }}
              className="min-h-[40px] px-2.5 rounded-lg border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 text-sky-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Keyboard className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Keys</span>
            </button>

            <button
              type="button"
              onClick={clearMidiLog}
              className="min-h-[40px] px-2.5 rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)] hover:border-[var(--vr-red)] hover:text-red-300 text-xs font-semibold flex items-center gap-1 text-[var(--vr-muted)] cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* SysEx Learn / Capture Inspector */}
        {captureEnabled && (
          <div className="px-4 py-2.5 border-b border-[var(--vr-border)] bg-[var(--vr-bg)] space-y-2">
            {captured ? (
              <>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[var(--vr-amber)]">
                    Captured Roland {captured.model === 'synth' ? 'Synth (00 00 71)' : 'Keyboard (62)'}
                  </span>
                  <span className="font-mono text-[11px] text-emerald-400">Checksum OK</span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-[11px] font-mono">
                  <div className="rounded border border-[var(--vr-border)] bg-[var(--vr-panel)] px-2 py-1">
                    <span className="text-[var(--vr-muted)]">ADDR: </span>
                    <span className="text-white font-bold">{toHex(captured.address)}</span>
                  </div>
                  <div className="rounded border border-[var(--vr-border)] bg-[var(--vr-panel)] px-2 py-1">
                    <span className="text-[var(--vr-muted)]">DATA: </span>
                    <span className="text-[var(--vr-amber)] font-bold">{toHex(captured.data)}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min={0}
                    max={127}
                    value={testValue}
                    onChange={(e) => setTestValue(Number(e.target.value))}
                    className="flex-1 accent-[var(--vr-red)]"
                    aria-label="Test SysEx byte value"
                  />
                  <span className="w-8 text-right font-mono text-xs tabular-nums text-[var(--vr-amber)] font-bold">
                    {testValue}
                  </span>
                  <button
                    type="button"
                    onClick={handleSendCapturedTest}
                    className="min-h-[38px] px-3 rounded-lg bg-[var(--vr-red)] hover:bg-[#f02e36] text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    Send DT1
                  </button>
                </div>
              </>
            ) : (
              <p className="text-xs text-[var(--vr-muted)]">
                Move any drawbar, knob, or switch on your VR-09 to capture its Roland SysEx Address &amp; test sending values back.
              </p>
            )}
          </div>
        )}

        {/* Log Stream (Newest First) */}
        <div className="flex-1 overflow-y-auto p-3 space-y-1.5 font-mono text-xs">
          {filteredEntries.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center gap-2 text-[var(--vr-muted)] p-6">
              <Terminal className="h-8 w-8 opacity-40" aria-hidden="true" />
              <p className="text-sm font-sans">No MIDI messages logged yet.</p>
              <p className="text-xs font-sans">
                Move a fader, pull a drawbar, or open the Demo Test Keyboard to inspect TX/RX hex frames.
              </p>
            </div>
          ) : (
            filteredEntries.map((entry) => {
              const isTx = entry.direction === 'tx';
              return (
                <div
                  key={entry.id}
                  className="rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)] px-2.5 py-2 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                          isTx
                            ? 'bg-[var(--vr-red)]/20 text-red-300 border border-[var(--vr-red)]/40'
                            : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        }`}
                      >
                        {entry.direction.toUpperCase()}
                      </span>
                      <span className="rounded bg-[var(--vr-panel-elevated)] px-1.5 py-0.5 text-[10px] uppercase text-[var(--vr-amber)]">
                        {entry.type}
                      </span>
                      {entry.channel !== undefined && (
                        <span className="text-[10px] text-[var(--vr-muted)] tabular-nums">
                          Ch {entry.channel}
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] text-[var(--vr-muted)] tabular-nums shrink-0">
                      {formatTimestamp(entry.timestamp)}
                    </span>
                  </div>

                  <div className="text-[var(--vr-text)] font-sans text-xs font-medium truncate">
                    {entry.summary}
                  </div>
                  <div className="text-[11px] text-[var(--vr-amber)]/90 break-all leading-relaxed">
                    {entry.hex}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
