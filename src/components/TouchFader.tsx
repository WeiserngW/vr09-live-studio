import { useCallback, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';

export type FaderAccent = 'red' | 'amber' | 'emerald' | 'sky';

export interface TouchFaderProps {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onChange: (value: number) => void;
  label?: string;
  sublabel?: string;
  accent?: FaderAccent;
  disabled?: boolean;
  muted?: boolean;
  orientation?: 'vertical' | 'horizontal';
  heightClass?: string;
  formatValue?: (val: number) => string;
  ariaLabel?: string;
}

const ACCENT_FILL: Record<FaderAccent, string> = {
  red: 'bg-[var(--vr-red)] shadow-[0_0_10px_rgba(227,38,46,0.45)]',
  amber: 'bg-[var(--vr-amber)] shadow-[0_0_10px_rgba(245,158,11,0.45)]',
  emerald: 'bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.45)]',
  sky: 'bg-sky-400 shadow-[0_0_10px_rgba(56,189,248,0.45)]',
};

const ACCENT_THUMB_LINE: Record<FaderAccent, string> = {
  red: 'bg-[var(--vr-red)]',
  amber: 'bg-[var(--vr-amber)]',
  emerald: 'bg-emerald-400',
  sky: 'bg-sky-400',
};

function clampAndStep(raw: number, min: number, max: number, step: number): number {
  const clamped = Math.max(min, Math.min(max, raw));
  const stepped = Math.round((clamped - min) / step) * step + min;
  return Math.max(min, Math.min(max, stepped));
}

/**
 * Hardware-style touch fader with pointer capture and touch-action: none.
 * Vertical mode drags UP to increase (min at bottom -> max at top).
 * Horizontal mode drags RIGHT to increase (min at left -> max at right).
 */
export function TouchFader({
  value,
  min = 0,
  max = 127,
  step = 1,
  onChange,
  label,
  sublabel,
  accent = 'red',
  disabled = false,
  muted = false,
  orientation = 'vertical',
  heightClass = 'h-44',
  formatValue,
  ariaLabel,
}: TouchFaderProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const range = Math.max(1, max - min);
  const pct = Math.max(0, Math.min(100, ((value - min) / range) * 100));

  const updateFromClientPos = useCallback(
    (clientX: number, clientY: number) => {
      if (disabled) return;
      const el = trackRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      let ratio: number;
      if (orientation === 'vertical') {
        // Bottom = min (0), Top = max (1)
        ratio = 1 - (clientY - rect.top) / rect.height;
      } else {
        // Left = min (0), Right = max (1)
        ratio = (clientX - rect.left) / rect.width;
      }

      const next = clampAndStep(min + ratio * range, min, max, step);
      if (next !== value) {
        onChange(next);
      }
    },
    [disabled, max, min, onChange, orientation, range, step, value],
  );

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    updateFromClientPos(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragging || disabled) return;
    e.preventDefault();
    updateFromClientPos(e.clientX, e.clientY);
  };

  const handlePointerEnd = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDragging(false);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    const coarse = Math.max(step, Math.round(range / 10));
    let next: number | null = null;

    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') next = value + step;
    else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') next = value - step;
    else if (e.key === 'PageUp') next = value + coarse;
    else if (e.key === 'PageDown') next = value - coarse;
    else if (e.key === 'Home') next = min;
    else if (e.key === 'End') next = max;

    if (next !== null) {
      e.preventDefault();
      const clamped = clampAndStep(next, min, max, step);
      if (clamped !== value) onChange(clamped);
    }
  };

  const displayValue = formatValue ? formatValue(value) : String(value);
  const fillClass = muted ? 'bg-zinc-600' : ACCENT_FILL[accent];
  const thumbLineClass = muted ? 'bg-zinc-400' : ACCENT_THUMB_LINE[accent];

  if (orientation === 'horizontal') {
    return (
      <div className="flex flex-col gap-1.5 select-none">
        {(label || sublabel) && (
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-medium text-[var(--vr-text)] truncate">{label}</span>
            <span className="lcd-readout text-xs font-semibold tabular-nums">
              {displayValue}
            </span>
          </div>
        )}
        <div
          ref={trackRef}
          role="slider"
          tabIndex={disabled ? -1 : 0}
          aria-label={ariaLabel ?? label ?? 'Fader'}
          aria-orientation="horizontal"
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={value}
          aria-disabled={disabled}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          onKeyDown={handleKeyDown}
          className={`relative h-11 min-w-[120px] flex items-center px-2 rounded-lg border touch-none cursor-ew-resize transition-colors focus-visible:outline-2 focus-visible:outline-[var(--vr-amber)] ${
            disabled
              ? 'opacity-45 cursor-not-allowed border-[var(--vr-border)] bg-[var(--vr-bg)]'
              : dragging
                ? 'border-[var(--vr-amber)] bg-[#14161a]'
                : 'border-[var(--vr-border)] bg-[var(--vr-bg)] hover:border-zinc-500'
          }`}
        >
          {/* Recessed rail */}
          <div className="relative w-full h-2.5 rounded-full bg-black/80 border border-zinc-800 overflow-hidden">
            <div
              className={`absolute inset-y-0 left-0 rounded-full transition-[width] duration-75 ${fillClass}`}
              style={{ width: `${pct}%` }}
            />
          </div>

          {/* Tactile thumb cap */}
          <div
            className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-5 h-7 rounded bg-gradient-to-b from-zinc-600 via-zinc-700 to-zinc-800 border border-zinc-400/60 shadow-md flex items-center justify-center"
            style={{ left: `calc(8px + (100% - 16px) * ${pct / 100})` }}
          >
            <span className={`w-0.5 h-4 rounded-full ${thumbLineClass}`} />
          </div>
        </div>
      </div>
    );
  }

  const stretchHeight = heightClass.includes('flex-1') || heightClass.includes('h-full');

  return (
    <div
      className={`flex flex-col items-center gap-1 select-none ${
        stretchHeight ? 'h-full min-h-0' : ''
      }`}
    >
      {/* Numeric LCD readout */}
      <div className="w-full text-center rounded bg-black/75 border border-[var(--vr-border)] px-1.5 py-0.5 text-xs lcd-readout tabular-nums font-semibold">
        {displayValue}
      </div>

      {/* Vertical Fader Well (minimum 48px wide touch hit area) */}
      <div
        ref={trackRef}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={ariaLabel ?? label ?? 'Fader'}
        aria-orientation="vertical"
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-disabled={disabled}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onKeyDown={handleKeyDown}
        className={`relative w-12 ${heightClass} rounded-lg border flex justify-center py-3 touch-none cursor-ns-resize transition-colors focus-visible:outline-2 focus-visible:outline-[var(--vr-amber)] ${
          disabled
            ? 'opacity-45 cursor-not-allowed border-[var(--vr-border)] bg-[var(--vr-bg)]'
            : dragging
              ? 'border-[var(--vr-amber)] bg-[#14161a]'
              : 'border-[var(--vr-border)] bg-[var(--vr-bg)] hover:border-zinc-500'
        }`}
      >
        {/* Hardware scale tick marks */}
        <div
          className="pointer-events-none absolute inset-y-3 inset-x-1.5 flex flex-col justify-between"
          aria-hidden="true"
        >
          {[0, 1, 2, 3, 4].map((tick) => (
            <div key={tick} className="flex justify-between items-center">
              <span className="w-1.5 h-px bg-zinc-700" />
              <span className="w-1.5 h-px bg-zinc-700" />
            </div>
          ))}
        </div>

        {/* Center recessed slot + LED fill */}
        <div className="relative w-2.5 h-full rounded-full bg-black/85 border border-zinc-800 overflow-hidden">
          <div
            className={`absolute inset-x-0 bottom-0 rounded-full ${fillClass}`}
            style={{ height: `${pct}%` }}
          />
        </div>

        {/* Tactile hardware fader cap */}
        <div
          className="pointer-events-none absolute left-1/2 -translate-x-1/2 translate-y-1/2 w-9 h-6 rounded-sm bg-gradient-to-b from-zinc-500 via-zinc-700 to-zinc-800 border border-zinc-400/70 shadow-[0_3px_8px_rgba(0,0,0,0.75)] flex items-center justify-center"
          style={{ bottom: `calc(12px + (100% - 24px) * ${pct / 100})` }}
        >
          <span className={`w-6 h-0.5 rounded-full ${thumbLineClass}`} />
        </div>
      </div>

      {(label || sublabel) && (
        <div className="text-center leading-tight max-w-[76px]">
          {label && (
            <div className="text-[11px] font-semibold text-[var(--vr-text)] truncate">
              {label}
            </div>
          )}
          {sublabel && (
            <div className="text-[10px] text-[var(--vr-muted)] truncate">{sublabel}</div>
          )}
        </div>
      )}
    </div>
  );
}
