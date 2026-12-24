import { useEffect, useMemo, useState } from 'react';
import {
  Compass,
  Lock,
  Minus,
  Plus,
  Save,
  Search,
  Star,
  Trash2,
  Unlock,
  Volume2,
  X,
} from 'lucide-react';
import { midiService } from '../midi/midiService';
import type { ToneCategory, ToneDefinition } from '../midi/types';
import {
  getChannelEngine,
  searchTones,
  TONE_CATEGORIES,
  VR09_CHANNEL_ROLES,
} from '../midi/vr09Tones';
import { useStudioStore } from '../store/useStudioStore';

export interface ToneFinderViewProps {
  initialTargetLayerId?: string | null;
}

type CategoryFilter = ToneCategory | 'All' | 'Favorites';

const CATEGORY_PILLS: readonly CategoryFilter[] = [
  'All',
  'Favorites',
  ...TONE_CATEGORIES.filter((c) => c !== 'All'),
];

const DIRECT_UPPER_ID = '__direct-upper__';
const DIRECT_LOWER_ID = '__direct-lower__';

export function ToneFinderView({ initialTargetLayerId = null }: ToneFinderViewProps) {
  const layers = useStudioStore((s) => s.layers);
  const updateLayer = useStudioStore((s) => s.updateLayer);
  const favoriteToneIds = useStudioStore((s) => s.favoriteToneIds);
  const toggleFavoriteTone = useStudioStore((s) => s.toggleFavoriteTone);
  const customTones = useStudioStore((s) => s.customTones);
  const addCustomTone = useStudioStore((s) => s.addCustomTone);
  const removeCustomTone = useStudioStore((s) => s.removeCustomTone);
  const sendRawBankPc = useStudioStore((s) => s.sendRawBankPc);
  const unlockAllTones = useStudioStore((s) => s.settings.unlockAllTones);
  const updateSettings = useStudioStore((s) => s.updateSettings);

  const [explorerOpen, setExplorerOpen] = useState(false);
  const [expMsb, setExpMsb] = useState(121);
  const [expLsb, setExpLsb] = useState(1);
  const [expProg, setExpProg] = useState(0);
  const [customName, setCustomName] = useState('');

  const [targetId, setTargetId] = useState<string>(() => {
    if (initialTargetLayerId) return initialTargetLayerId;
    return layers[0]?.id ?? DIRECT_UPPER_ID;
  });
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<CategoryFilter>('All');
  const [directSelectedToneId, setDirectSelectedToneId] = useState<Record<string, string>>({});

  useEffect(() => {
    if (initialTargetLayerId) {
      setTargetId(initialTargetLayerId);
    }
  }, [initialTargetLayerId]);

  // If the selected layer was removed, fall back cleanly
  const selectedLayer = useMemo(
    () => layers.find((l) => l.id === targetId) ?? null,
    [layers, targetId],
  );

  const targetChannel = useMemo(() => {
    if (selectedLayer) return selectedLayer.channel;
    if (targetId === DIRECT_LOWER_ID) return 3;
    return 4;
  }, [selectedLayer, targetId]);

  const activeToneId = selectedLayer
    ? selectedLayer.toneId
    : directSelectedToneId[targetId] ?? null;

  const channelEngine = getChannelEngine(targetChannel);
  const engineLabel =
    channelEngine === 'panel'
      ? 'VR-09 Panel Engine'
      : channelEngine === 'drum'
        ? 'VR-09 Drum Engine'
        : 'GM2 Engine';

  const favoriteSet = useMemo(() => new Set(favoriteToneIds), [favoriteToneIds]);

  const visibleTones = useMemo(() => {
    const base = searchTones({
      channel: targetChannel,
      unlockAll: unlockAllTones,
      category: category === 'Favorites' ? 'All' : category,
      query,
    });
    const q = query.trim().toLowerCase();
    const matchingCustom = customTones.filter((t) => {
      if (category !== 'All' && category !== 'Favorites' && t.category !== category) return false;
      if (q && !t.name.toLowerCase().includes(q) && !t.category.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
    const combined = [...matchingCustom, ...base];
    if (category === 'Favorites') {
      return combined.filter((t) => favoriteSet.has(t.id));
    }
    return combined;
  }, [category, customTones, favoriteSet, query, targetChannel, unlockAllTones]);

  const auditionHiddenTone = (msb: number, lsb: number, prog: number) => {
    const m = Math.max(0, Math.min(127, msb));
    const l = Math.max(0, Math.min(127, lsb));
    const p = Math.max(0, Math.min(127, prog));
    setExpMsb(m);
    setExpLsb(l);
    setExpProg(p);
    sendRawBankPc(targetChannel, m, l, p);
  };

  const handleSaveHiddenTone = () => {
    const trimmed = customName.trim() || `Hidden ${expMsb}/${expLsb}/${expProg}`;
    const saved = addCustomTone({
      name: trimmed,
      category: 'GM2',
      engine: expMsb === 120 ? 'drum' : expMsb === 85 ? 'panel' : 'gm2',
      bankMsb: expMsb,
      bankLsb: expLsb,
      program: expProg,
      tags: ['hidden', 'custom'],
    });
    setCustomName('');
    handleSelectTone(saved);
  };

  const handleSelectTone = (tone: ToneDefinition) => {
    if (selectedLayer) {
      updateLayer(selectedLayer.id, { toneId: tone.id });
    } else {
      midiService.sendProgramChange(targetChannel, tone.bankMsb, tone.bankLsb, tone.program);
      setDirectSelectedToneId((prev) => ({ ...prev, [targetId]: tone.id }));
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] p-3 sm:p-4 space-y-4">
      {/* 1. TARGET LAYER / PART SELECTOR */}
      <section
        aria-label="Target Layer or Part"
        className="rounded-xl border border-[var(--vr-border)] bg-[var(--vr-panel)] p-3 space-y-2.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--vr-muted)]">
              Target Destination
            </h2>
            <span className="rounded bg-black/75 border border-[var(--vr-border)] px-2 py-0.5 text-xs lcd-readout tabular-nums">
              Ch {targetChannel} • {VR09_CHANNEL_ROLES[targetChannel]}
            </span>
          </div>

          {/* Unlock All + Hidden Bank Explorer Toggles */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setExplorerOpen((v) => !v)}
              aria-pressed={explorerOpen}
              className={`min-h-[44px] px-3.5 rounded-lg border text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer ${
                explorerOpen
                  ? 'border-[var(--vr-red)] bg-[var(--vr-red)]/18 text-white'
                  : 'border-[var(--vr-border)] bg-[var(--vr-bg)] text-[var(--vr-amber)] hover:border-[var(--vr-amber)]'
              }`}
            >
              <Compass className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Hidden Bank Explorer</span>
            </button>

            <button
              type="button"
              onClick={() => updateSettings({ unlockAllTones: !unlockAllTones })}
              aria-pressed={unlockAllTones}
              className={`min-h-[44px] px-3.5 rounded-lg border text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer ${
                unlockAllTones
                  ? 'border-[var(--vr-amber)] bg-[var(--vr-amber)]/20 text-[var(--vr-amber)]'
                  : 'border-[var(--vr-border)] bg-[var(--vr-bg)] text-[var(--vr-muted)] hover:text-white'
              }`}
            >
              {unlockAllTones ? (
                <Unlock className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span>
                {unlockAllTones ? 'Unlock All: ON (All Engines)' : `Filtered: ${engineLabel}`}
              </span>
            </button>
          </div>
        </div>

        {/* Hidden Bank / GM2 Variation Explorer */}
        {explorerOpen && (
          <div className="rounded-lg border border-[var(--vr-amber)]/45 bg-[var(--vr-bg)] p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--vr-amber)]">
                Hidden Tone &amp; GM2 Variation Explorer (Ch {targetChannel})
              </span>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: 'GM2 Var 1', msb: 121, lsb: 1 },
                  { label: 'GM2 Var 2', msb: 121, lsb: 2 },
                  { label: 'GM2 Var 3', msb: 121, lsb: 3 },
                  { label: 'VR-09 Panel', msb: 85, lsb: 64 },
                  { label: 'Drums', msb: 120, lsb: 0 },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => auditionHiddenTone(preset.msb, preset.lsb, expProg)}
                    className="min-h-[34px] px-2.5 rounded border border-[var(--vr-border)] bg-[var(--vr-panel)] hover:border-[var(--vr-amber)] text-[11px] font-bold text-[var(--vr-text)] cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {[
                { label: 'MSB (CC 0)', val: expMsb, set: (v: number) => auditionHiddenTone(v, expLsb, expProg) },
                { label: 'LSB / Var (CC 32)', val: expLsb, set: (v: number) => auditionHiddenTone(expMsb, v, expProg) },
                { label: 'Program (PC)', val: expProg, set: (v: number) => auditionHiddenTone(expMsb, expLsb, v) },
              ].map((ctrl) => (
                <div
                  key={ctrl.label}
                  className="flex items-center justify-between rounded-lg border border-[var(--vr-border)] bg-[var(--vr-panel)] p-1.5"
                >
                  <button
                    type="button"
                    onClick={() => ctrl.set(ctrl.val - 1)}
                    className="min-h-[40px] min-w-[40px] rounded bg-[var(--vr-bg)] hover:bg-white/10 flex items-center justify-center cursor-pointer"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <div className="text-center">
                    <div className="text-[10px] text-[var(--vr-muted)] uppercase font-bold">
                      {ctrl.label}
                    </div>
                    <div className="lcd-readout text-sm font-mono font-bold tabular-nums">
                      {ctrl.val}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => ctrl.set(ctrl.val + 1)}
                    className="min-h-[40px] min-w-[40px] rounded bg-[var(--vr-bg)] hover:bg-white/10 flex items-center justify-center cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder={`Name this sound (e.g. Hidden Strings ${expMsb}/${expLsb}/${expProg})...`}
                className="flex-1 min-w-[200px] min-h-[44px] px-3 rounded-lg border border-[var(--vr-border)] bg-[var(--vr-panel)] text-xs text-white focus:outline-none focus:border-[var(--vr-amber)]"
              />
              <button
                type="button"
                onClick={handleSaveHiddenTone}
                className="min-h-[44px] px-4 rounded-lg bg-[var(--vr-red)] hover:bg-[#f02e36] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="h-4 w-4" aria-hidden="true" />
                Save to Tone Finder
              </button>
            </div>

            {customTones.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[var(--vr-border)]">
                <span className="text-[10px] font-bold uppercase text-[var(--vr-muted)]">
                  Saved ({customTones.length}):
                </span>
                {customTones.map((ct) => (
                  <span
                    key={ct.id}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[var(--vr-border)] bg-[var(--vr-panel)] text-[11px]"
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectTone(ct)}
                      className="font-semibold text-[var(--vr-amber)] hover:underline cursor-pointer"
                    >
                      {ct.name}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeCustomTone(ct.id)}
                      aria-label={`Remove custom tone ${ct.name}`}
                      className="text-[var(--vr-muted)] hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {layers.map((layer) => {
            const active = selectedLayer?.id === layer.id;
            return (
              <button
                key={layer.id}
                type="button"
                onClick={() => setTargetId(layer.id)}
                aria-pressed={active}
                className={`min-h-[44px] px-3 rounded-lg border text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
                  active
                    ? 'border-[var(--vr-red)] bg-[var(--vr-red)]/20 text-white'
                    : 'border-[var(--vr-border)] bg-[var(--vr-bg)] text-[var(--vr-muted)] hover:text-white hover:border-zinc-500'
                }`}
              >
                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-black/60 text-[var(--vr-amber)] tabular-nums">
                  Ch {layer.channel}
                </span>
                <span className="font-bold">{layer.name}</span>
                <span className="text-[10px] opacity-75 hidden sm:inline">
                  ({VR09_CHANNEL_ROLES[layer.channel]})
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setTargetId(DIRECT_UPPER_ID)}
            aria-pressed={!selectedLayer && targetId === DIRECT_UPPER_ID}
            className={`min-h-[44px] px-3 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              !selectedLayer && targetId === DIRECT_UPPER_ID
                ? 'border-sky-400 bg-sky-500/20 text-sky-100'
                : 'border-[var(--vr-border)] bg-[var(--vr-bg)] text-[var(--vr-muted)] hover:text-white'
            }`}
          >
            <span>Upper (Ch 4)</span>
          </button>

          <button
            type="button"
            onClick={() => setTargetId(DIRECT_LOWER_ID)}
            aria-pressed={!selectedLayer && targetId === DIRECT_LOWER_ID}
            className={`min-h-[44px] px-3 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              !selectedLayer && targetId === DIRECT_LOWER_ID
                ? 'border-sky-400 bg-sky-500/20 text-sky-100'
                : 'border-[var(--vr-border)] bg-[var(--vr-bg)] text-[var(--vr-muted)] hover:text-white'
            }`}
          >
            <span>Lower (Ch 3)</span>
          </button>
        </div>
      </section>

      {/* 2. INSTANT SEARCH BAR + CATEGORY PILLS */}
      <section className="space-y-3">
        <div className="relative flex items-center">
          <Search
            className="pointer-events-none absolute left-3.5 h-4 w-4 text-[var(--vr-muted)]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tones by name, category, or tag (e.g. rhodes, b3, pad, brass)..."
            aria-label="Search VR-09 tones"
            className="w-full min-h-[48px] pl-10 pr-12 rounded-xl border border-[var(--vr-border)] bg-[var(--vr-panel)] text-sm text-[var(--vr-text)] placeholder:text-[var(--vr-muted)] focus:border-[var(--vr-amber)] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-1 min-h-[44px] min-w-[44px] rounded-lg flex items-center justify-center text-[var(--vr-muted)] hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {CATEGORY_PILLS.map((pill) => {
            const active = category === pill;
            return (
              <button
                key={pill}
                type="button"
                onClick={() => setCategory(pill)}
                aria-pressed={active}
                className={`min-h-[44px] px-3.5 rounded-lg border text-xs font-bold whitespace-nowrap flex items-center gap-1.5 transition-colors cursor-pointer ${
                  active
                    ? 'border-[var(--vr-amber)] bg-[var(--vr-amber)]/20 text-[var(--vr-amber)]'
                    : 'border-[var(--vr-border)] bg-[var(--vr-panel)] text-[var(--vr-muted)] hover:text-white hover:border-zinc-500'
                }`}
              >
                {pill === 'Favorites' && (
                  <Star className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                )}
                <span>{pill}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. TOUCH-FRIENDLY TONE GRID */}
      <section aria-label="Tone Catalog" className="space-y-2">
        <div className="flex items-center justify-between text-xs text-[var(--vr-muted)]">
          <span>
            Showing <strong className="text-[var(--vr-text)] tabular-nums">{visibleTones.length}</strong>{' '}
            {visibleTones.length === 1 ? 'tone' : 'tones'} • Tap any card to assign &amp; audition immediately
          </span>
        </div>

        {visibleTones.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--vr-border)] bg-[var(--vr-panel)] p-10 text-center space-y-2">
            <p className="text-sm text-[var(--vr-text)] font-semibold">No matching tones found.</p>
            <p className="text-xs text-[var(--vr-muted)]">
              Try clearing your search or toggling <strong>Unlock All</strong> to browse tones from other VR-09 engines.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
            {visibleTones.map((tone) => {
              const isSelected = activeToneId === tone.id;
              const isFav = favoriteSet.has(tone.id);

              return (
                <div
                  key={tone.id}
                  className={`rounded-xl border flex items-stretch overflow-hidden transition-all ${
                    isSelected
                      ? 'border-[var(--vr-red)] bg-[var(--vr-panel-elevated)] shadow-[0_0_16px_rgba(227,38,46,0.2)]'
                      : 'border-[var(--vr-border)] bg-[var(--vr-panel)] hover:border-zinc-500'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleSelectTone(tone)}
                    aria-pressed={isSelected}
                    className="flex-1 min-h-[76px] p-3 text-left flex flex-col justify-between gap-1.5 cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider border ${
                          tone.engine === 'panel'
                            ? 'border-sky-500/40 bg-sky-500/15 text-sky-300'
                            : tone.engine === 'drum'
                              ? 'border-[var(--vr-amber)]/40 bg-[var(--vr-amber)]/15 text-[var(--vr-amber)]'
                              : 'border-zinc-600 bg-zinc-800 text-zinc-300'
                        }`}
                      >
                        {tone.category}
                      </span>

                      {isSelected && (
                        <span className="flex items-center gap-1 text-[10px] font-extrabold uppercase text-[var(--vr-red)]">
                          <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                          ACTIVE
                        </span>
                      )}
                    </div>

                    <div className="text-sm font-bold text-[var(--vr-text)] leading-snug">
                      {tone.name}
                    </div>

                    <div className="text-[11px] font-mono tabular-nums text-[var(--vr-muted)]">
                      MSB {tone.bankMsb} • LSB {tone.bankLsb} • PC {tone.program}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleFavoriteTone(tone.id)}
                    aria-pressed={isFav}
                    aria-label={isFav ? `Remove ${tone.name} from favorites` : `Favorite ${tone.name}`}
                    className={`min-w-[48px] min-h-[48px] border-l border-[var(--vr-border)] flex items-center justify-center transition-colors cursor-pointer ${
                      isFav
                        ? 'bg-[var(--vr-amber)]/15 text-[var(--vr-amber)]'
                        : 'text-zinc-500 hover:text-[var(--vr-amber)] hover:bg-white/5'
                    }`}
                  >
                    <Star
                      className={`h-5 w-5 ${isFav ? 'fill-current' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
