import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  ListMusic,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';

export function SetlistView() {
  const setlist = useStudioStore((s) => s.setlist);
  const activeSetlistIndex = useStudioStore((s) => s.activeSetlistIndex);
  const presets = useStudioStore((s) => s.presets);

  const selectSetlistIndex = useStudioStore((s) => s.selectSetlistIndex);
  const nextSong = useStudioStore((s) => s.nextSong);
  const prevSong = useStudioStore((s) => s.prevSong);
  const addSetlistItem = useStudioStore((s) => s.addSetlistItem);
  const updateSetlistItem = useStudioStore((s) => s.updateSetlistItem);
  const removeSetlistItem = useStudioStore((s) => s.removeSetlistItem);
  const moveSetlistItem = useStudioStore((s) => s.moveSetlistItem);

  const [addOpen, setAddOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newKey, setNewKey] = useState('');
  const [newBpm, setNewBpm] = useState('120');
  const [newPresetId, setNewPresetId] = useState(() => presets[0]?.id ?? '');
  const [newNotes, setNewNotes] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const currentSong = setlist[activeSetlistIndex] ?? null;
  const upcomingSong = setlist[activeSetlistIndex + 1] ?? null;
  const presetMap = new Map(presets.map((p) => [p.id, p]));

  const handleAddSong = () => {
    const title = newTitle.trim();
    if (!title) return;
    const parsedBpm = Number(newBpm);
    addSetlistItem({
      id: `set-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title,
      presetId: newPresetId || presets[0]?.id || '',
      key: newKey.trim() || undefined,
      bpm: Number.isFinite(parsedBpm) && parsedBpm >= 40 && parsedBpm <= 240 ? parsedBpm : undefined,
      notes: newNotes.trim() || undefined,
    });
    setNewTitle('');
    setNewKey('');
    setNewBpm('120');
    setNewNotes('');
    setAddOpen(false);
  };

  return (
    <div className="mx-auto max-w-[1440px] p-3 sm:p-4 space-y-4">
      {/* 1. BIG STAGE TRANSPORT (PREV / CURRENT & NEXT / NEXT) */}
      <section
        aria-label="Setlist Transport"
        className="rounded-xl border border-[var(--vr-border)] bg-[var(--vr-panel)] p-3.5"
      >
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-stretch">
          <button
            type="button"
            onClick={prevSong}
            disabled={setlist.length === 0 || activeSetlistIndex <= 0}
            className="md:col-span-3 min-h-[64px] px-4 rounded-xl border border-[var(--vr-border)] bg-[var(--vr-bg)] hover:border-zinc-500 disabled:opacity-35 text-sm font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            <span>PREV</span>
          </button>

          <div className="md:col-span-6 rounded-xl border border-[var(--vr-red)]/50 bg-[var(--vr-bg)] px-4 py-3 flex flex-col justify-center text-center space-y-1">
            {currentSong ? (
              <>
                <div className="flex items-center justify-center gap-2 text-[11px] font-mono uppercase tracking-wider text-[var(--vr-amber)] tabular-nums">
                  <span>
                    SONG {activeSetlistIndex + 1} / {setlist.length}
                  </span>
                  {currentSong.key && <span>• KEY {currentSong.key}</span>}
                  {currentSong.bpm && <span>• {currentSong.bpm} BPM</span>}
                </div>
                <div className="text-lg sm:text-xl font-extrabold text-[var(--vr-text)] truncate">
                  {currentSong.title}
                </div>
                <div className="text-xs text-[var(--vr-muted)] truncate">
                  {upcomingSong ? (
                    <>
                      Next: <span className="text-[var(--vr-text)] font-semibold">{upcomingSong.title}</span>
                    </>
                  ) : (
                    'End of Setlist'
                  )}
                </div>
              </>
            ) : (
              <div className="text-sm text-[var(--vr-muted)]">No songs in setlist</div>
            )}
          </div>

          <button
            type="button"
            onClick={nextSong}
            disabled={setlist.length === 0 || activeSetlistIndex >= setlist.length - 1}
            className="md:col-span-3 min-h-[64px] px-4 rounded-xl bg-[var(--vr-red)] hover:bg-[#f02e36] disabled:opacity-35 text-white text-sm font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <span>NEXT</span>
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </section>

      {/* 2. ADD SONG BAR */}
      <section className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ListMusic className="h-4 w-4 text-[var(--vr-amber)]" aria-hidden="true" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--vr-muted)]">
            Gig Setlist ({setlist.length} {setlist.length === 1 ? 'Song' : 'Songs'})
          </h2>
        </div>

        <button
          type="button"
          onClick={() => {
            if (!newPresetId && presets[0]) setNewPresetId(presets[0].id);
            setAddOpen((v) => !v);
          }}
          className="min-h-[44px] px-4 rounded-lg border border-[var(--vr-border)] bg-[var(--vr-panel)] hover:border-[var(--vr-amber)] hover:text-[var(--vr-amber)] text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{addOpen ? 'Close Form' : 'Add Song'}</span>
        </button>
      </section>

      {addOpen && (
        <section className="rounded-xl border border-[var(--vr-amber)]/50 bg-[var(--vr-panel)] p-3.5 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <label className="sm:col-span-5 space-y-1">
              <span className="text-[11px] font-semibold uppercase text-[var(--vr-muted)]">
                Song Title
              </span>
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAddSong();
                }}
                placeholder="e.g. Superstition"
                autoFocus
                className="w-full min-h-[44px] rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)] px-3 text-sm text-[var(--vr-text)] focus:border-[var(--vr-amber)] focus:outline-none"
              />
            </label>

            <label className="sm:col-span-2 space-y-1">
              <span className="text-[11px] font-semibold uppercase text-[var(--vr-muted)]">
                Key
              </span>
              <input
                type="text"
                value={newKey}
                onChange={(e) => setNewKey(e.target.value)}
                placeholder="Eb"
                className="w-full min-h-[44px] rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)] px-3 text-sm text-[var(--vr-text)]"
              />
            </label>

            <label className="sm:col-span-2 space-y-1">
              <span className="text-[11px] font-semibold uppercase text-[var(--vr-muted)]">
                BPM
              </span>
              <input
                type="number"
                min={40}
                max={240}
                value={newBpm}
                onChange={(e) => setNewBpm(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)] px-3 text-sm font-mono tabular-nums text-[var(--vr-text)]"
              />
            </label>

            <label className="sm:col-span-3 space-y-1">
              <span className="text-[11px] font-semibold uppercase text-[var(--vr-muted)]">
                Linked Preset
              </span>
              <select
                value={newPresetId}
                onChange={(e) => setNewPresetId(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)] px-2.5 text-xs text-[var(--vr-text)]"
              >
                {presets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex flex-wrap items-end gap-2.5">
            <label className="flex-1 min-w-[220px] space-y-1">
              <span className="text-[11px] font-semibold uppercase text-[var(--vr-muted)]">
                Performance Notes
              </span>
              <input
                type="text"
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                placeholder="e.g. Start on Clav, bring brass on chorus..."
                className="w-full min-h-[44px] rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)] px-3 text-sm text-[var(--vr-text)]"
              />
            </label>

            <button
              type="button"
              onClick={handleAddSong}
              disabled={!newTitle.trim()}
              className="min-h-[44px] px-5 rounded-lg bg-[var(--vr-red)] disabled:opacity-40 text-white text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              <span>Add to Setlist</span>
            </button>
          </div>
        </section>
      )}

      {/* 3. REORDERABLE SONG ROWS */}
      <section className="space-y-2.5">
        {setlist.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--vr-border)] bg-[var(--vr-panel)] p-10 text-center text-sm text-[var(--vr-muted)]">
            Your setlist is empty. Click <strong>Add Song</strong> to build a gig sheet.
          </div>
        ) : (
          setlist.map((item, idx) => {
            const isActive = idx === activeSetlistIndex;
            const linkedPreset = presetMap.get(item.presetId);
            const isConfirming = confirmDeleteId === item.id;

            return (
              <div
                key={item.id}
                className={`rounded-xl border p-3 flex flex-col lg:flex-row lg:items-center gap-3 transition-colors ${
                  isActive
                    ? 'border-[var(--vr-red)] bg-[var(--vr-panel-elevated)] shadow-[0_0_16px_rgba(227,38,46,0.18)]'
                    : 'border-[var(--vr-border)] bg-[var(--vr-panel)] hover:border-zinc-500'
                }`}
              >
                {/* Selectable Song Header */}
                <button
                  type="button"
                  onClick={() => selectSetlistIndex(idx)}
                  className="flex-1 text-left flex items-start gap-3 min-w-0 cursor-pointer"
                >
                  <span
                    className={`min-w-[36px] min-h-[36px] rounded-lg border flex items-center justify-center text-xs font-mono font-bold tabular-nums shrink-0 ${
                      isActive
                        ? 'border-[var(--vr-red)] bg-[var(--vr-red)] text-white'
                        : 'border-[var(--vr-border)] bg-[var(--vr-bg)] text-[var(--vr-muted)]'
                    }`}
                  >
                    {idx + 1}
                  </span>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm sm:text-base font-bold text-[var(--vr-text)] truncate">
                        {item.title}
                      </span>
                      {item.key && (
                        <span className="rounded bg-black/75 border border-[var(--vr-border)] px-2 py-0.5 text-[11px] font-mono font-bold text-[var(--vr-amber)]">
                          Key {item.key}
                        </span>
                      )}
                      {item.bpm && (
                        <span className="rounded bg-black/75 border border-[var(--vr-border)] px-2 py-0.5 text-[11px] font-mono tabular-nums text-sky-300">
                          {item.bpm} BPM
                        </span>
                      )}
                    </div>
                    {item.notes && (
                      <p className="text-xs text-[var(--vr-muted)] leading-snug">{item.notes}</p>
                    )}
                    {!linkedPreset && item.presetId && (
                      <p className="text-[11px] text-[var(--vr-amber)]">
                        Linked preset not found — select a preset on the right.
                      </p>
                    )}
                  </div>
                </button>

                {/* Linked Preset Selector + Reorder + Delete */}
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={item.presetId}
                    onChange={(e) => updateSetlistItem(item.id, { presetId: e.target.value })}
                    aria-label={`Linked preset for ${item.title}`}
                    className="min-h-[44px] max-w-[240px] rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)] px-2.5 text-xs font-semibold text-[var(--vr-text)]"
                  >
                    {presets.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => moveSetlistItem(idx, idx - 1)}
                    disabled={idx === 0}
                    aria-label={`Move ${item.title} up`}
                    className="min-h-[44px] min-w-[44px] rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)] hover:border-zinc-500 disabled:opacity-30 flex items-center justify-center text-[var(--vr-text)] cursor-pointer"
                  >
                    <ArrowUp className="h-4 w-4" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={() => moveSetlistItem(idx, idx + 1)}
                    disabled={idx === setlist.length - 1}
                    aria-label={`Move ${item.title} down`}
                    className="min-h-[44px] min-w-[44px] rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)] hover:border-zinc-500 disabled:opacity-30 flex items-center justify-center text-[var(--vr-text)] cursor-pointer"
                  >
                    <ArrowDown className="h-4 w-4" aria-hidden="true" />
                  </button>

                  {!isConfirming ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(item.id)}
                      aria-label={`Remove ${item.title} from setlist`}
                      className="min-h-[44px] min-w-[44px] rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)] hover:border-[var(--vr-red)] hover:text-red-300 flex items-center justify-center text-[var(--vr-muted)] cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  ) : (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          removeSetlistItem(item.id);
                          setConfirmDeleteId(null);
                        }}
                        className="min-h-[44px] px-2.5 rounded-lg bg-[var(--vr-red)] text-white text-xs font-bold cursor-pointer"
                      >
                        Remove?
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        aria-label="Cancel remove"
                        className="min-h-[44px] min-w-[44px] rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)] flex items-center justify-center text-[var(--vr-muted)] hover:text-white cursor-pointer"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </section>
    </div>
  );
}
