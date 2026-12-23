import { SlidersHorizontal } from 'lucide-react';

export function App() {
  return (
    <div className="min-h-dvh bg-[var(--vr-bg)] text-[var(--vr-text)] flex flex-col">
      <header className="border-b border-[var(--vr-border)] bg-[var(--vr-panel)] px-4 py-3 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span
            className="inline-block h-3 w-3 rounded-full bg-[var(--vr-red)] shadow-[0_0_8px_var(--vr-red)]"
            aria-hidden="true"
          />
          <SlidersHorizontal className="h-5 w-5 text-[var(--vr-red)]" aria-hidden="true" />
          <div>
            <h1 className="text-base font-semibold tracking-wide uppercase">
              Roland VR-09 Live Studio
            </h1>
            <p className="text-xs text-[var(--vr-muted)]">
              Offline-first Web MIDI Companion &amp; Multi-Layer Router
            </p>
          </div>
        </div>
        <div className="rounded border border-[var(--vr-border)] bg-[var(--vr-bg)] px-3 py-1.5 text-xs lcd-readout">
          READY • 000
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-xl border border-[var(--vr-border)] bg-[var(--vr-panel)] p-6 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--vr-muted)]">
              Hardware Theme Initialized
            </span>
            <span className="text-xs lcd-readout tabular-nums">CH 01–16</span>
          </div>
          <p className="text-sm text-[var(--vr-muted)]">
            Scaffold ready for MIDI SysEx engine, Multi-Layer Router, and Touch Stage UI.
          </p>
        </div>
      </main>
    </div>
  );
}

export default App;
