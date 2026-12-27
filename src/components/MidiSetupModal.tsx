import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  Download,
  Info,
  Keyboard,
  RefreshCw,
  SlidersHorizontal,
  Upload,
  X,
} from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';

export interface MidiSetupModalProps {
  open: boolean;
  onClose: () => void;
}

interface PianoKeyDef {
  note: number;
  label: string;
  isBlack: boolean;
  whiteIndex: number;
}

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const BLACK_SEMITONES = new Set([1, 3, 6, 8, 10]);

// C3 (48) through C5 (72) inclusive
const TEST_KEYS: PianoKeyDef[] = (() => {
  const keys: PianoKeyDef[] = [];
  let whiteIdx = 0;
  for (let note = 48; note <= 72; note++) {
    const semitone = note % 12;
    const octave = Math.floor(note / 12) - 1;
    const isBlack = BLACK_SEMITONES.has(semitone);
    keys.push({
      note,
      label: `${NOTE_NAMES[semitone]}${octave}`,
      isBlack,
      whiteIndex: isBlack ? whiteIdx - 1 : whiteIdx,
    });
    if (!isBlack) whiteIdx++;
  }
  return keys;
})();

const WHITE_KEYS = TEST_KEYS.filter((k) => !k.isBlack);
const BLACK_KEYS = TEST_KEYS.filter((k) => k.isBlack);
const CHANNELS = Array.from({ length: 16 }, (_, i) => i + 1);

export function MidiSetupModal({ open, onClose }: MidiSetupModalProps) {
  const midiStatus = useStudioStore((s) => s.midiStatus);
  const demoMode = useStudioStore((s) => s.demoMode);
  const midiInputs = useStudioStore((s) => s.midiInputs);
  const midiOutputs = useStudioStore((s) => s.midiOutputs);
  const selectedInputId = useStudioStore((s) => s.selectedInputId);
  const selectedOutputId = useStudioStore((s) => s.selectedOutputId);
  const initMidi = useStudioStore((s) => s.initMidi);
  const selectMidiInput = useStudioStore((s) => s.selectMidiInput);
  const selectMidiOutput = useStudioStore((s) => s.selectMidiOutput);
  const setDemoMode = useStudioStore((s) => s.setDemoMode);

  const settings = useStudioStore((s) => s.settings);
  const updateSettings = useStudioStore((s) => s.updateSettings);
  const activeVoiceCount = useStudioStore((s) => s.activeVoiceCount);
  const triggerVirtualNote = useStudioStore((s) => s.triggerVirtualNote);
  const releaseVirtualNote = useStudioStore((s) => s.releaseVirtualNote);
  const panic = useStudioStore((s) => s.panic);

  const exportBackupJson = useStudioStore((s) => s.exportBackupJson);
  const importBackupJson = useStudioStore((s) => s.importBackupJson);

  const [pressedNotes, setPressedNotes] = useState<Set<number>>(() => new Set());
  const pressedNotesRef = useRef<Set<number>>(new Set());
  const [testVelocity, setTestVelocity] = useState(100);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteJson, setPasteJson] = useState('');
  const [backupMessage, setBackupMessage] = useState<{
    kind: 'ok' | 'err';
    text: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open && pressedNotesRef.current.size > 0) {
      for (const note of pressedNotesRef.current) {
        releaseVirtualNote(note);
      }
      pressedNotesRef.current.clear();
      setPressedNotes(new Set());
    }
  }, [open, releaseVirtualNote]);

  useEffect(() => {
    return () => {
      if (pressedNotesRef.current.size > 0) {
        for (const note of pressedNotesRef.current) {
          releaseVirtualNote(note);
        }
        pressedNotesRef.current.clear();
      }
    };
  }, [releaseVirtualNote]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const pressKey = (note: number) => {
    if (pressedNotesRef.current.has(note)) return;
    pressedNotesRef.current.add(note);
    setPressedNotes(new Set(pressedNotesRef.current));
    triggerVirtualNote(note, testVelocity);
  };

  const releaseKey = (note: number) => {
    if (!pressedNotesRef.current.has(note)) return;
    pressedNotesRef.current.delete(note);
    setPressedNotes(new Set(pressedNotesRef.current));
    releaseVirtualNote(note);
  };

  const handleExport = () => {
    const json = exportBackupJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `vr09-studio-backup-${dateStamp}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupMessage({ kind: 'ok', text: `Exported backup (${dateStamp}).` });
  };

  const handleImportText = (text: string) => {
    const result = importBackupJson(text);
    if (result.ok) {
      setBackupMessage({ kind: 'ok', text: 'Backup imported successfully.' });
      setPasteJson('');
      setPasteOpen(false);
    } else {
      setBackupMessage({ kind: 'err', text: result.error ?? 'Import failed.' });
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        handleImportText(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="MIDI Setup and Test Keyboard"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[92dvh] overflow-y-auto rounded-2xl border border-[var(--vr-border)] bg-[var(--vr-panel)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="sticky top-0 z-10 px-4 py-3 border-b border-[var(--vr-border)] bg-[var(--vr-panel)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-[var(--vr-red)]" aria-hidden="true" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--vr-text)]">
              MIDI Setup, Backup &amp; Demo Keyboard
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close MIDI Setup"
            className="min-h-[44px] min-w-[44px] rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)] hover:border-zinc-500 flex items-center justify-center text-[var(--vr-muted)] hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-4 space-y-5">
          {/* 1. Hardware Ports & Demo Mode */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--vr-muted)]">
                Hardware MIDI Ports ({midiStatus.toUpperCase()})
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void initMidi()}
                  className="min-h-[44px] px-3 rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)] hover:border-zinc-500 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Scan Ports
                </button>
                <button
                  type="button"
                  onClick={() => setDemoMode(!demoMode)}
                  aria-pressed={demoMode}
                  className={`min-h-[44px] px-3.5 rounded-lg border text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                    demoMode
                      ? 'border-[var(--vr-amber)] bg-[var(--vr-amber)]/20 text-[var(--vr-amber)]'
                      : 'border-[var(--vr-border)] bg-[var(--vr-bg)] text-[var(--vr-muted)] hover:text-white'
                  }`}
                >
                  Demo Mode: {demoMode ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>

            {/* Live iPad / VR-09 Connection Diagnostics */}
            {midiOutputs.length === 0 && (
              <div className="rounded-xl border border-[var(--vr-amber)]/50 bg-[var(--vr-amber)]/10 p-3 text-xs space-y-1.5">
                {typeof navigator === 'undefined' ||
                typeof navigator.requestMIDIAccess !== 'function' ? (
                  <>
                    <div className="font-bold text-[var(--vr-red)]">
                      Web MIDI ไม่รองรับบนเบราว์เซอร์นี้ (Safari / Chrome บน iPad/iPhone บล็อก Web MIDI)
                    </div>
                    <p className="text-[var(--vr-text)]">
                      บน iPad/iPhone กรุณาเปิดลิงก์นี้ผ่านแอป <strong>Web MIDI Browser</strong> (จาก App Store) เพื่อให้หน้าเว็บมองเห็นสาย USB MIDI ของ VR-09 ครับ
                    </p>
                  </>
                ) : (
                  <>
                    <div className="font-bold text-[var(--vr-amber)]">
                      รองรับ Web MIDI แล้ว แต่ยังไม่พบพอร์ต VR-09 (0 MIDI ports)
                    </div>
                    <ol className="list-decimal list-inside space-y-0.5 text-[var(--vr-text)]">
                      <li>
                        บน VR-09 กด <strong>MENU → SYSTEM → USB Driver</strong> เปลี่ยนเป็น{' '}
                        <strong>GENERIC</strong> แล้ว <strong>ปิด-เปิดเครื่อง VR-09 ใหม่ 1 ครั้ง</strong>
                      </li>
                      <li>
                        เสียบสาย USB เข้าช่อง <strong>USB COMPUTER</strong> ด้านหลัง VR-09 (ไม่ใช่ช่อง USB MEMORY)
                      </li>
                      <li>กดปุ่ม <strong>Scan Ports</strong> ด้านบนอีกครั้ง</li>
                    </ol>
                  </>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[var(--vr-text)]">
                  MIDI Input (From VR-09)
                </span>
                <select
                  value={selectedInputId ?? ''}
                  onChange={(e) => selectMidiInput(e.target.value || null)}
                  className="w-full min-h-[44px] rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)] px-3 text-sm text-[var(--vr-text)]"
                >
                  <option value="">-- No MIDI Input --</option>
                  {midiInputs.map((port) => (
                    <option key={port.id} value={port.id}>
                      {port.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[var(--vr-text)]">
                  MIDI Output (To VR-09)
                </span>
                <select
                  value={selectedOutputId ?? ''}
                  onChange={(e) => selectMidiOutput(e.target.value || null)}
                  className="w-full min-h-[44px] rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)] px-3 text-sm text-[var(--vr-text)]"
                >
                  <option value="">-- No MIDI Output --</option>
                  {midiOutputs.map((port) => (
                    <option key={port.id} value={port.id}>
                      {port.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </section>

          {/* 2. VR-09 Hardware Setup Guide */}
          <section className="rounded-xl border border-sky-500/35 bg-sky-500/10 p-3.5 space-y-2">
            <div className="flex items-center gap-2 text-sky-300 text-xs font-bold uppercase tracking-wider">
              <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Roland VR-09 Setup Guide (MIDI In Mode 2)</span>
            </div>
            <ul className="text-xs text-sky-100/90 space-y-1 list-disc pl-5 leading-relaxed">
              <li>
                On your VR-09 press <strong>MENU → MIDI → MIDI In Mode = Mode 2</strong> to unlock independent channels:
                <strong> Ch 4 Upper</strong>, <strong>Ch 3 Lower</strong>, <strong>Ch 1 Piano Dual</strong>,{' '}
                <strong>Ch 2 Pedal</strong>, <strong>Ch 11 Drum</strong>, and <strong>Ch 5–10 / 12–15 GM2</strong>.
              </li>
              <li>
                <strong>Local Control:</strong> Keep <em>Auto Local Control</em> enabled. Multi-Layer presets automatically send{' '}
                <code>CC 122 = 0 (Local OFF)</code> so keys route cleanly through the studio without double-triggering; Registration presets restore{' '}
                <code>CC 122 = 127 (Local ON)</code>.
              </li>
            </ul>
          </section>

          {/* 3. Channel & Routing Settings */}
          <section className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--vr-muted)]">
              Routing Channels &amp; Local Control
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[var(--vr-text)]">
                  Primary Input Channel
                </span>
                <select
                  value={settings.primaryInputChannel}
                  onChange={(e) =>
                    updateSettings({ primaryInputChannel: Number(e.target.value) })
                  }
                  className="w-full min-h-[44px] rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)] px-3 text-sm text-[var(--vr-text)]"
                >
                  {CHANNELS.map((ch) => (
                    <option key={ch} value={ch}>
                      Channel {ch} {ch === 4 ? '(VR-09 Upper)' : ''}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[var(--vr-text)]">
                  Control Channel (Reg / Local)
                </span>
                <select
                  value={settings.controlChannel}
                  onChange={(e) =>
                    updateSettings({ controlChannel: Number(e.target.value) })
                  }
                  className="w-full min-h-[44px] rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)] px-3 text-sm text-[var(--vr-text)]"
                >
                  {CHANNELS.map((ch) => (
                    <option key={ch} value={ch}>
                      Channel {ch} {ch === 16 ? '(Default)' : ''}
                    </option>
                  ))}
                </select>
              </label>

              <div className="flex flex-col justify-end">
                <button
                  type="button"
                  onClick={() =>
                    updateSettings({ autoLocalControl: !settings.autoLocalControl })
                  }
                  aria-pressed={settings.autoLocalControl}
                  className={`min-h-[44px] w-full px-3 rounded-lg border text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                    settings.autoLocalControl
                      ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-200'
                      : 'border-[var(--vr-border)] bg-[var(--vr-bg)] text-[var(--vr-muted)]'
                  }`}
                >
                  Auto Local: {settings.autoLocalControl ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>
          </section>

          {/* 4. Demo Mode Mini Test Keyboard (C3–C5) */}
          <section className="rounded-xl border border-[var(--vr-border)] bg-[var(--vr-bg)] p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Keyboard className="h-4 w-4 text-[var(--vr-amber)]" aria-hidden="true" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--vr-text)]">
                  Demo Mode Mini Test Keyboard (C3–C5)
                </h3>
                <span className="rounded bg-black/75 border border-[var(--vr-border)] px-2 py-0.5 text-xs lcd-readout tabular-nums">
                  VOICES {activeVoiceCount}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { label: 'Soft 64', vel: 64 },
                  { label: 'Med 100', vel: 100 },
                  { label: 'Hard 120', vel: 120 },
                ].map((opt) => (
                  <button
                    key={opt.vel}
                    type="button"
                    onClick={() => setTestVelocity(opt.vel)}
                    aria-pressed={testVelocity === opt.vel}
                    className={`min-h-[44px] px-2.5 rounded-lg border text-xs font-mono font-bold cursor-pointer ${
                      testVelocity === opt.vel
                        ? 'border-[var(--vr-amber)] bg-[var(--vr-amber)]/15 text-[var(--vr-amber)]'
                        : 'border-[var(--vr-border)] bg-[var(--vr-panel)] text-[var(--vr-muted)] hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    pressedNotesRef.current.clear();
                    setPressedNotes(new Set());
                    panic();
                  }}
                  className="min-h-[44px] px-3 rounded-lg border border-[var(--vr-red)]/60 bg-[var(--vr-red)]/15 text-red-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <AlertOctagon className="h-3.5 w-3.5" aria-hidden="true" />
                  All Off
                </button>
              </div>
            </div>

            {/* Interactive 2-Octave Keyboard (C3..C5) */}
            <div className="relative h-36 select-none touch-none rounded-lg overflow-hidden border border-[var(--vr-border)] bg-black">
              {/* White keys */}
              <div className="flex h-full w-full">
                {WHITE_KEYS.map((k) => {
                  const down = pressedNotes.has(k.note);
                  return (
                    <button
                      key={k.note}
                      type="button"
                      onPointerDown={(e) => {
                        e.preventDefault();
                        pressKey(k.note);
                      }}
                      onPointerUp={() => releaseKey(k.note)}
                      onPointerLeave={() => releaseKey(k.note)}
                      onPointerCancel={() => releaseKey(k.note)}
                      aria-label={`Play ${k.label}`}
                      className={`relative flex-1 h-full border-r border-zinc-400 last:border-r-0 flex flex-col justify-end items-center pb-2 text-[10px] font-mono font-bold transition-colors cursor-pointer touch-none ${
                        down
                          ? 'bg-[var(--vr-amber)] text-black'
                          : 'bg-[#f4f1ea] text-zinc-700 hover:bg-zinc-200'
                      }`}
                    >
                      <span>{k.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Black keys overlaid */}
              {BLACK_KEYS.map((k) => {
                const down = pressedNotes.has(k.note);
                const leftPct = ((k.whiteIndex + 0.68) / WHITE_KEYS.length) * 100;
                const widthPct = (0.64 / WHITE_KEYS.length) * 100;
                return (
                  <button
                    key={k.note}
                    type="button"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      pressKey(k.note);
                    }}
                    onPointerUp={(e) => {
                      e.stopPropagation();
                      releaseKey(k.note);
                    }}
                    onPointerLeave={() => releaseKey(k.note)}
                    onPointerCancel={() => releaseKey(k.note)}
                    aria-label={`Play ${k.label}`}
                    style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                    className={`absolute top-0 h-[58%] rounded-b-md border border-zinc-800 z-10 shadow-md transition-colors cursor-pointer touch-none ${
                      down
                        ? 'bg-[var(--vr-red)] border-red-300'
                        : 'bg-[#181a1f] hover:bg-zinc-800'
                    }`}
                  />
                );
              })}
            </div>
          </section>

          {/* 5. JSON Backup Export & Import */}
          <section className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--vr-muted)]">
              JSON Backup &amp; Restore
            </h3>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleExport}
                className="min-h-[44px] px-4 rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)] hover:border-[var(--vr-amber)] text-xs font-semibold flex items-center gap-2 cursor-pointer"
              >
                <Download className="h-4 w-4 text-[var(--vr-amber)]" aria-hidden="true" />
                Export Backup (.json)
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[44px] px-4 rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)] hover:border-sky-400 text-xs font-semibold flex items-center gap-2 cursor-pointer"
              >
                <Upload className="h-4 w-4 text-sky-400" aria-hidden="true" />
                Import File (.json)
              </button>

              <button
                type="button"
                onClick={() => setPasteOpen((v) => !v)}
                className="min-h-[44px] px-3.5 rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)] hover:border-zinc-500 text-xs font-semibold text-[var(--vr-muted)] hover:text-white cursor-pointer"
              >
                {pasteOpen ? 'Hide Paste JSON' : 'Paste JSON'}
              </button>
            </div>

            {pasteOpen && (
              <div className="space-y-2">
                <textarea
                  rows={4}
                  value={pasteJson}
                  onChange={(e) => setPasteJson(e.target.value)}
                  placeholder='Paste exported StudioBackupV1 JSON here...'
                  className="w-full rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)] p-2.5 font-mono text-xs text-[var(--vr-text)] focus:border-[var(--vr-amber)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleImportText(pasteJson)}
                  disabled={!pasteJson.trim()}
                  className="min-h-[44px] px-4 rounded-lg bg-[var(--vr-red)] disabled:opacity-40 text-white text-xs font-bold cursor-pointer"
                >
                  Apply Pasted Backup
                </button>
              </div>
            )}

            {backupMessage && (
              <div
                className={`rounded-lg border px-3 py-2 text-xs flex items-center gap-2 ${
                  backupMessage.kind === 'ok'
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                    : 'border-[var(--vr-red)]/50 bg-[var(--vr-red)]/15 text-red-200'
                }`}
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{backupMessage.text}</span>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
