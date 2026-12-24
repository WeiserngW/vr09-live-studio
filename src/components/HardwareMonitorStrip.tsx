import { Disc3, Eye } from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';

const DRAWBAR_FOOTAGES = ["16'", "5⅓'", "8'", "4'", "2⅔'", "2'", "1⅗'", "1⅓'", "1'"] as const;
const DRAWBAR_BAR_COLORS = [
  'bg-amber-800',
  'bg-amber-800',
  'bg-zinc-200',
  'bg-zinc-200',
  'bg-zinc-500',
  'bg-zinc-200',
  'bg-zinc-500',
  'bg-zinc-500',
  'bg-zinc-200',
] as const;

const VIB_LABELS = ['V1', 'V2', 'V3', 'C1', 'C2', 'C3'] as const;

function MiniMeter({ label, value }: { label: string; value: number }) {
  const pct = Math.max(0, Math.min(100, Math.round((value / 127) * 100)));
  return (
    <div className="flex flex-col gap-1 min-w-[64px]">
      <div className="flex items-center justify-between text-[10px] font-mono">
        <span className="text-[var(--vr-muted)] font-bold">{label}</span>
        <span className="text-[var(--vr-amber)] tabular-nums font-bold">{value}</span>
      </div>
      <div className="h-1.5 w-full rounded-full bg-[var(--vr-bg)] overflow-hidden border border-[var(--vr-border)]">
        <div
          className="h-full bg-[var(--vr-amber)] transition-all duration-100"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

/**
 * Compact read-only monitor reflecting physical Roland VR-09 front-panel controls
 * (9 Drawbars, Rotary/Percussion/Vib-Chorus LEDs, and 6 FX knobs) via passive SysEx/CC sync.
 */
export function HardwareMonitorStrip() {
  const organ = useStudioStore((s) => s.organ);
  const effects = useStudioStore((s) => s.effects);

  const vibLabel = organ.vibChorusOn
    ? VIB_LABELS[organ.vibChorusType] ?? 'C3'
    : 'OFF';

  return (
    <section
      aria-label="VR-09 Hardware Panel Monitor"
      className="rounded-xl border border-[var(--vr-border)] bg-[var(--vr-panel)]/90 px-3 py-2.5 select-none"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-1.5">
          <Eye className="h-3.5 w-3.5 text-[var(--vr-amber)]" aria-hidden="true" />
          <span className="text-[10px] font-extrabold uppercase tracking-widest text-[var(--vr-amber)]">
            VR-09 PANEL MONITOR
          </span>
          <span className="text-[10px] font-mono text-[var(--vr-muted)]">
            (Read-only • synced from keyboard)
          </span>
        </div>

        {/* Physical Organ Switch LEDs */}
        <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono font-bold">
          <span
            className={`px-2 py-0.5 rounded border flex items-center gap-1 ${
              organ.rotarySpeed === 1
                ? 'border-[var(--vr-red)]/60 bg-[var(--vr-red)]/15 text-white'
                : 'border-[var(--vr-border)] bg-[var(--vr-bg)] text-[var(--vr-muted)]'
            }`}
          >
            <Disc3 className="h-3 w-3" aria-hidden="true" />
            ROTARY: {organ.rotarySpeed === 1 ? 'FAST' : 'SLOW'}
          </span>

          {organ.rotaryBrake && (
            <span className="px-2 py-0.5 rounded border border-[var(--vr-amber)]/60 bg-[var(--vr-amber)]/15 text-[var(--vr-amber)]">
              BRAKE
            </span>
          )}

          <span
            className={`px-2 py-0.5 rounded border ${
              organ.percussionOn
                ? 'border-[var(--vr-amber)]/60 bg-[var(--vr-amber)]/15 text-[var(--vr-amber)]'
                : 'border-[var(--vr-border)] bg-[var(--vr-bg)] text-[var(--vr-muted)]'
            }`}
          >
            PERC: {organ.percussionOn ? (organ.percussionHarmonic === 1 ? '3RD' : '2ND') : 'OFF'}
          </span>

          <span
            className={`px-2 py-0.5 rounded border ${
              organ.vibChorusOn
                ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                : 'border-[var(--vr-border)] bg-[var(--vr-bg)] text-[var(--vr-muted)]'
            }`}
          >
            V/C: {vibLabel}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
        {/* 9 Mini Read-Only Drawbar Bars */}
        <div className="lg:col-span-5 flex items-end gap-1.5 rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)] px-2.5 py-2">
          {organ.drawbars.map((val, idx) => {
            const fillPct = Math.round((val / 8) * 100);
            return (
              <div key={DRAWBAR_FOOTAGES[idx]} className="flex-1 flex flex-col items-center gap-1">
                <span className="text-[10px] font-mono font-bold tabular-nums text-[var(--vr-amber)] leading-none">
                  {val}
                </span>
                <div className="w-full h-10 rounded-sm bg-zinc-900 border border-zinc-800 relative overflow-hidden">
                  <div
                    className={`absolute top-0 inset-x-0 transition-all duration-100 ${DRAWBAR_BAR_COLORS[idx]}`}
                    style={{ height: `${fillPct}%` }}
                  />
                </div>
                <span className="text-[9px] font-mono text-[var(--vr-muted)] leading-none">
                  {DRAWBAR_FOOTAGES[idx]}
                </span>
              </div>
            );
          })}
        </div>

        {/* 6 Physical FX Knob Meters */}
        <div className="lg:col-span-7 grid grid-cols-3 sm:grid-cols-6 gap-2.5">
          <MiniMeter label="OD" value={effects.overdriveLevel} />
          <MiniMeter label="TONE" value={effects.tone} />
          <MiniMeter label="COMP" value={effects.compressor} />
          <MiniMeter label="MFX" value={effects.mfxSwitch ? effects.mfxDepth : 0} />
          <MiniMeter label="DELAY" value={effects.delayLevel} />
          <MiniMeter label="REVERB" value={effects.reverbLevel} />
        </div>
      </div>
    </section>
  );
}
