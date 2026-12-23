import { useCallback, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import { useStudioStore } from '../store/useStudioStore';

export interface DrawbarSpec {
  footage: string;
  color: 'brown' | 'ivory' | 'black';
}

export const DRAWBAR_SPECS: readonly DrawbarSpec[] = [
  { footage: "16'", color: 'brown' },
  { footage: "5⅓'", color: 'brown' },
  { footage: "8'", color: 'ivory' },
  { footage: "4'", color: 'ivory' },
  { footage: "2⅔'", color: 'black' },
  { footage: "2'", color: 'ivory' },
  { footage: "1⅗'", color: 'black' },
  { footage: "1⅓'", color: 'black' },
  { footage: "1'", color: 'ivory' },
] as const;

const QUICK_DRAWBAR_PRESETS: ReadonlyArray<{ label: string; values: readonly number[] }> = [
  { label: '888000000', values: [8, 8, 8, 0, 0, 0, 0, 0, 0] },
  { label: '888888888', values: [8, 8, 8, 8, 8, 8, 8, 8, 8] },
  { label: '800000008', values: [8, 0, 0, 0, 0, 0, 0, 0, 8] },
  { label: '848000000', values: [8, 4, 8, 0, 0, 0, 0, 0, 0] },
];

function capStyle(color: DrawbarSpec['color']): {
  bg: string;
  text: string;
  border: string;
} {
  if (color === 'brown') {
    return {
      bg: 'bg-[var(--vr-drawbar-brown)]',
      text: 'text-amber-50',
      border: 'border-amber-900/80',
    };
  }
  if (color === 'ivory') {
    return {
      bg: 'bg-[var(--vr-drawbar-ivory)]',
      text: 'text-zinc-900',
      border: 'border-zinc-300',
    };
  }
  return {
    bg: 'bg-[var(--vr-drawbar-black)]',
    text: 'text-zinc-100',
    border: 'border-zinc-600',
  };
}

interface SingleDrawbarProps {
  index: number;
  spec: DrawbarSpec;
  value: number;
  compact: boolean;
  onChange: (index: number, value: number) => void;
}

function SingleDrawbar({ index, spec, value, compact, onChange }: SingleDrawbarProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState(false);

  // Pull DOWNWARD to increase: 0 at top -> 8 at bottom
  const updateFromClientY = useCallback(
    (clientY: number) => {
      const el = trackRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.height <= 0) return;

      const ratio = (clientY - rect.top) / rect.height;
      const next = Math.max(0, Math.min(8, Math.round(ratio * 8)));
      if (next !== value) {
        onChange(index, next);
      }
    },
    [index, onChange, value],
  );

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    updateFromClientY(e.clientY);
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    e.preventDefault();
    updateFromClientY(e.clientY);
  };

  const handlePointerEnd = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDragging(false);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    let next: number | null = null;
    // Downward pull increases drawbar registration; support both ArrowDown (+1) and ArrowUp (-1)
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = Math.min(8, value + 1);
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') next = Math.max(0, value - 1);
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = 8;

    if (next !== null) {
      e.preventDefault();
      if (next !== value) onChange(index, next);
    }
  };

  const cap = capStyle(spec.color);
  const pct = (value / 8) * 100;
  const trackHeight = compact ? 'h-32' : 'h-44';

  return (
    <div className="flex flex-col items-center gap-1 select-none min-w-[44px] flex-1">
      {/* Footage label */}
      <span className="text-[10px] font-semibold text-[var(--vr-muted)] tracking-tight">
        {spec.footage}
      </span>

      {/* Drawbar track (pull down = higher value) */}
      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label={`Drawbar ${spec.footage}`}
        aria-orientation="vertical"
        aria-valuemin={0}
        aria-valuemax={8}
        aria-valuenow={value}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onKeyDown={handleKeyDown}
        className={`relative w-full min-w-[44px] ${trackHeight} rounded-md border bg-[#0d0e10] touch-none cursor-ns-resize overflow-hidden transition-colors focus-visible:outline-2 focus-visible:outline-[var(--vr-amber)] ${
          dragging
            ? 'border-[var(--vr-amber)]'
            : 'border-[var(--vr-border)] hover:border-zinc-500'
        }`}
      >
        {/* 0..8 ruler marks */}
        <div
          className="pointer-events-none absolute inset-y-2 inset-x-1 flex flex-col justify-between"
          aria-hidden="true"
        >
          {[0, 2, 4, 6, 8].map((n) => (
            <div key={n} className="w-full h-px bg-zinc-800/80" />
          ))}
        </div>

        {/* Metal drawbar stem pulled from top */}
        <div
          className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-3 bg-gradient-to-r from-zinc-600 via-zinc-400 to-zinc-600 border-x border-zinc-700"
          style={{ height: `calc(14px + (100% - 28px) * ${pct / 100})` }}
        />

        {/* Authentic colored drawbar cap */}
        <div
          className={`pointer-events-none absolute left-1/2 -translate-x-1/2 -translate-y-1/2 w-[86%] max-w-[36px] h-7 rounded-sm border shadow-[0_3px_6px_rgba(0,0,0,0.8)] flex items-center justify-center font-bold text-xs tabular-nums ${cap.bg} ${cap.text} ${cap.border}`}
          style={{ top: `calc(14px + (100% - 28px) * ${pct / 100})` }}
        >
          {value}
        </div>
      </div>

      {/* Amber LCD value readout */}
      <span className="lcd-readout text-[11px] font-semibold tabular-nums">{value}</span>
    </div>
  );
}

export interface DrawbarBankProps {
  compact?: boolean;
  showPresets?: boolean;
}

export function DrawbarBank({ compact = false, showPresets = true }: DrawbarBankProps) {
  const drawbars = useStudioStore((s) => s.organ.drawbars);
  const setDrawbar = useStudioStore((s) => s.setDrawbar);
  const applyDrawbarPreset = useStudioStore((s) => s.applyDrawbarPreset);

  const currentSignature = drawbars.join('');

  return (
    <div className="rounded-xl border border-[var(--vr-border)] bg-[var(--vr-panel)] p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-[var(--vr-text)]">
            Harmonic Bars
          </span>
          <span className="rounded bg-black/75 border border-[var(--vr-border)] px-2 py-0.5 text-xs lcd-readout tabular-nums">
            {currentSignature}
          </span>
        </div>

        {showPresets && (
          <div className="flex flex-wrap items-center gap-1.5">
            {QUICK_DRAWBAR_PRESETS.map((preset) => {
              const isMatch = currentSignature === preset.label;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => applyDrawbarPreset(preset.values)}
                  className={`min-h-[44px] px-2.5 rounded-lg border text-[11px] font-mono tabular-nums font-semibold transition-colors cursor-pointer ${
                    isMatch
                      ? 'border-[var(--vr-amber)] bg-[var(--vr-amber)]/15 text-[var(--vr-amber)]'
                      : 'border-[var(--vr-border)] bg-[var(--vr-bg)] text-[var(--vr-muted)] hover:text-[var(--vr-text)] hover:border-zinc-500'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 9 Drawbars pulling downward (0 at top -> 8 at bottom) */}
      <div className="flex items-stretch gap-1 sm:gap-1.5 overflow-x-auto pb-0.5">
        {DRAWBAR_SPECS.map((spec, idx) => (
          <SingleDrawbar
            key={spec.footage}
            index={idx}
            spec={spec}
            value={drawbars[idx] ?? 0}
            compact={compact}
            onChange={setDrawbar}
          />
        ))}
      </div>
    </div>
  );
}
