import { useState } from 'react';
import {
  Check,
  Disc3,
  Flame,
  Lock,
  PauseOctagon,
  Plus,
  Radio,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { getToneById } from '../midi/vr09Tones';
import { useStudioStore } from '../store/useStudioStore';
import { DrawbarBank } from './DrawbarBank';
import { TouchFader } from './TouchFader';

export function QuickPlayView() {
  const presets = useStudioStore((s) => s.presets);
  const activePresetId = useStudioStore((s) => s.activePresetId);
  const activeMode = useStudioStore((s) => s.activeMode);
  const recallPreset = useStudioStore((s) => s.recallPreset);
  const saveCurrentAsPreset = useStudioStore((s) => s.saveCurrentAsPreset);

  const layers = useStudioStore((s) => s.layers);
  const layerVoiceCounts = useStudioStore((s) => s.layerVoiceCounts);
  const activeVoiceCount = useStudioStore((s) => s.activeVoiceCount);
  const softCeiling = useStudioStore((s) => s.settings.softCeiling);
  const setLayerVolume = useStudioStore((s) => s.setLayerVolume);
  const toggleLayerMute = useStudioStore((s) => s.toggleLayerMute);
  const toggleLayerLatch = useStudioStore((s) => s.toggleLayerLatch);
  const masterSwell = useStudioStore((s) => s.masterSwell);
  const setMasterSwell = useStudioStore((s) => s.setMasterSwell);

  const organ = useStudioStore((s) => s.organ);
  const setOrganParam = useStudioStore((s) => s.setOrganParam);
  const effects = useStudioStore((s) => s.effects);
  const setEffectParam = useStudioStore((s) => s.setEffectParam);
  const localControlOn = useStudioStore((s) => s.localControlOn);
  const setLocalControl = useStudioStore((s) => s.setLocalControl);

  const synth = useStudioStore((s) => s.synth);
  const setSynthActivePart = useStudioStore((s) => s.setSynthActivePart);
  const setSynthPartialParam = useStudioStore((s) => s.setSynthPartialParam);

  const [saveOpen, setSaveOpen] = useState(false);
  const [presetName, setPresetName] = useState('');
  const [lastOverdriveLevel, setLastOverdriveLevel] = useState(48);

  const activePartialIndex = synth.activePartial === 'all' ? 0 : synth.activePartial - 1;
  const activePartial = synth.partials[activePartialIndex] ?? synth.partials[0];
  const overdriveActive = effects.overdriveLevel > 0;

  const handleToggleOverdrive = () => {
    if (overdriveActive) {
      setLastOverdriveLevel(effects.overdriveLevel);
      setEffectParam('overdriveLevel', 0);
    } else {
      setEffectParam('overdriveLevel', Math.max(24, lastOverdriveLevel));
    }
  };

  const handleSavePreset = () => {
    const trimmed = presetName.trim();
    if (!trimmed) return;
    saveCurrentAsPreset(trimmed);
    setPresetName('');
    setSaveOpen(false);
  };

  return (
    <div className="mx-auto max-w-[1440px] p-3 sm:p-4 space-y-4">
      {/* ZONE 1: PRESET GRID (4x2 on iPad/Desktop, 2x4 on iPhone) */}
      <section aria-label="Stage Presets" className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--vr-muted)]">
              1 • Stage Presets
            </h2>
            <span className="text-xs text-[var(--vr-muted)]">
              ({presets.length} pads)
            </span>
          </div>

          {!saveOpen ? (
            <button
              type="button"
              onClick={() => setSaveOpen(true)}
              className="min-h-[44px] px-3.5 rounded-lg border border-[var(--vr-border)] bg-[var(--vr-panel)] hover:border-[var(--vr-amber)] hover:text-[var(--vr-amber)] text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Save Current</span>
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={presetName}
                onChange={(e) => setPresetName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSavePreset();
                  if (e.key === 'Escape') setSaveOpen(false);
                }}
                placeholder="New preset name..."
                autoFocus
                className="min-h-[44px] px-3 rounded-lg border border-[var(--vr-amber)] bg-[var(--vr-bg)] text-sm text-[var(--vr-text)] placeholder:text-[var(--vr-muted)] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleSavePreset}
                disabled={!presetName.trim()}
                className="min-h-[44px] px-3.5 rounded-lg bg-[var(--vr-red)] disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <Check className="h-4 w-4" aria-hidden="true" />
                Save
              </button>
              <button
                type="button"
                onClick={() => {
                  setSaveOpen(false);
                  setPresetName('');
                }}
                aria-label="Cancel saving preset"
                className="min-h-[44px] min-w-[44px] rounded-lg border border-[var(--vr-border)] bg-[var(--vr-panel)] flex items-center justify-center text-[var(--vr-muted)] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {presets.map((preset) => {
            const isActive = preset.id === activePresetId;
            const isMulti = preset.type === 'multilayer';
            const badgeText = isMulti
              ? `MULTI • ${preset.layers?.length ?? 0}L`
              : `REG ${preset.registrationBank ?? 1}-${preset.registrationSlot ?? 1}`;

            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => recallPreset(preset.id)}
                aria-pressed={isActive}
                className={`relative min-h-[88px] rounded-xl border p-3 text-left flex flex-col justify-between gap-2 overflow-hidden transition-all active:scale-[0.98] cursor-pointer ${
                  isActive
                    ? 'border-[var(--vr-red)] bg-[var(--vr-panel-elevated)] shadow-[0_0_20px_rgba(227,38,46,0.22)]'
                    : 'border-[var(--vr-border)] bg-[var(--vr-panel)] hover:border-zinc-500 hover:bg-[var(--vr-panel-elevated)]/70'
                }`}
              >
                {/* Roland Red active LED bar */}
                <span
                  className={`absolute inset-x-0 top-0 h-1 transition-colors ${
                    isActive
                      ? 'bg-[var(--vr-red)] shadow-[0_0_10px_var(--vr-red)]'
                      : 'bg-zinc-700/60'
                  }`}
                  aria-hidden="true"
                />

                <div className="flex items-center justify-between gap-1.5 pt-0.5">
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider border ${
                      isMulti
                        ? 'border-sky-500/40 bg-sky-500/15 text-sky-300'
                        : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                    }`}
                  >
                    {badgeText}
                  </span>

                  {isActive ? (
                    <span className="flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-[var(--vr-red)]">
                      <span className="h-2 w-2 rounded-full bg-[var(--vr-red)] shadow-[0_0_6px_var(--vr-red)]" />
                      ON
                    </span>
                  ) : preset.bpm ? (
                    <span className="text-[10px] font-mono tabular-nums text-[var(--vr-muted)]">
                      {preset.bpm} BPM
                    </span>
                  ) : null}
                </div>

                <div className="text-sm font-bold leading-snug text-[var(--vr-text)] line-clamp-2">
                  {preset.name}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* ZONE 2: PER-LAYER LIVE FADER MIXER + MASTER SWELL */}
      <section
        aria-label="Per-Layer Live Fader Mixer"
        className="rounded-xl border border-[var(--vr-border)] bg-[var(--vr-panel)] p-3 sm:p-4 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--vr-muted)]">
              2 • Live Layer Fader Mixer
            </h2>
            <span className="rounded bg-black/75 border border-[var(--vr-border)] px-2 py-0.5 text-xs lcd-readout tabular-nums">
              VOICES {activeVoiceCount}
              {softCeiling !== null ? ` / ${softCeiling}` : ''}
            </span>
          </div>

          {activeMode === 'registration' && (
            <span className="text-xs text-emerald-300/90">
              Native Registration Mode • Select a MULTI preset to route layers
            </span>
          )}
        </div>

        <div className="flex items-stretch gap-3 overflow-x-auto pb-1">
          {layers.length === 0 ? (
            <div className="flex-1 min-h-[240px] rounded-xl border border-dashed border-[var(--vr-border)] bg-[var(--vr-bg)] flex items-center justify-center p-6 text-sm text-[var(--vr-muted)]">
              No layers configured. Select a Multi-Layer preset or add layers in the Multi-Layer tab.
            </div>
          ) : (
            layers.map((layer) => {
              const voiceCount = layerVoiceCounts[layer.id] ?? 0;
              const isSounding = voiceCount > 0;
              const toneName = getToneById(layer.toneId)?.name ?? layer.toneId;

              return (
                <div
                  key={layer.id}
                  className={`shrink-0 w-[118px] sm:w-[132px] rounded-xl border p-2.5 flex flex-col items-center gap-2.5 transition-colors ${
                    layer.muted || !layer.enabled
                      ? 'border-[var(--vr-border)] bg-[var(--vr-bg)]/60 opacity-75'
                      : isSounding
                        ? 'border-emerald-500/50 bg-[var(--vr-bg)] shadow-[0_0_16px_rgba(16,185,129,0.12)]'
                        : 'border-[var(--vr-border)] bg-[var(--vr-bg)]'
                  }`}
                >
                  {/* Channel Badge + Active Voice LED */}
                  <div className="w-full flex items-center justify-between gap-1">
                    <span className="rounded bg-[var(--vr-panel-elevated)] border border-[var(--vr-border)] px-1.5 py-0.5 text-[10px] font-mono font-bold text-[var(--vr-text)] tabular-nums">
                      Ch {layer.channel}
                    </span>
                    <span
                      className="flex items-center gap-1 text-[10px] font-mono tabular-nums"
                      title={`Active voices: ${voiceCount}`}
                    >
                      <span
                        className={`h-2.5 w-2.5 rounded-full transition-all ${
                          isSounding
                            ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]'
                            : 'bg-zinc-700'
                        }`}
                        aria-hidden="true"
                      />
                      <span
                        className={
                          isSounding ? 'text-emerald-300 font-bold' : 'text-[var(--vr-muted)]'
                        }
                      >
                        {voiceCount}
                      </span>
                    </span>
                  </div>

                  {/* Layer Name + Tone Subtitle */}
                  <div className="w-full text-center leading-tight">
                    <div className="text-xs font-bold text-[var(--vr-text)] truncate">
                      {layer.name}
                    </div>
                    <div className="text-[10px] text-[var(--vr-muted)] truncate">
                      {toneName}
                    </div>
                  </div>

                  {/* Dedicated Vertical Volume Fader (CC 7) */}
                  <TouchFader
                    value={layer.volume}
                    min={0}
                    max={127}
                    onChange={(v) => setLayerVolume(layer.id, v)}
                    accent={layer.latch ? 'amber' : 'red'}
                    muted={layer.muted || !layer.enabled}
                    heightClass="h-40"
                    ariaLabel={`${layer.name} volume`}
                  />

                  {/* MUTE & LATCH Tactile Buttons (≥ 44px height, redundant text + LED) */}
                  <div className="w-full grid grid-cols-1 gap-2">
                    <button
                      type="button"
                      onClick={() => toggleLayerMute(layer.id)}
                      aria-pressed={layer.muted}
                      className={`min-h-[44px] w-full rounded-lg border text-xs font-extrabold tracking-wider uppercase flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                        layer.muted
                          ? 'border-[var(--vr-red)] bg-[var(--vr-red)]/20 text-red-200'
                          : 'border-[var(--vr-border)] bg-[var(--vr-panel)] text-[var(--vr-text)] hover:border-zinc-500'
                      }`}
                    >
                      {layer.muted ? (
                        <VolumeX className="h-3.5 w-3.5 text-[var(--vr-red)]" aria-hidden="true" />
                      ) : (
                        <Volume2 className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                      )}
                      <span>{layer.muted ? 'MUTE' : 'ON'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleLayerLatch(layer.id)}
                      aria-pressed={layer.latch}
                      className={`min-h-[44px] w-full rounded-lg border text-xs font-extrabold tracking-wider uppercase flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                        layer.latch
                          ? 'border-[var(--vr-amber)] bg-[var(--vr-amber)]/20 text-[var(--vr-amber)] shadow-[0_0_12px_rgba(245,158,11,0.2)]'
                          : 'border-[var(--vr-border)] bg-[var(--vr-panel)] text-[var(--vr-muted)] hover:text-[var(--vr-text)] hover:border-zinc-500'
                      }`}
                    >
                      <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{layer.latch ? 'LATCH' : 'HOLD'}</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}

          {/* Master Swell Fader (CC 11) pinned right beside layer faders */}
          <div className="shrink-0 w-[124px] sm:w-[136px] rounded-xl border-2 border-[var(--vr-amber)]/50 bg-[#171613] p-2.5 flex flex-col items-center justify-between gap-2.5 ml-auto">
            <div className="w-full flex items-center justify-between">
              <span className="rounded bg-[var(--vr-amber)]/20 border border-[var(--vr-amber)]/40 px-1.5 py-0.5 text-[10px] font-mono font-bold text-[var(--vr-amber)]">
                CC 11
              </span>
              <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--vr-amber)]">
                MASTER
              </span>
            </div>

            <div className="w-full text-center leading-tight">
              <div className="text-xs font-extrabold text-[var(--vr-text)]">
                Master Swell
              </div>
              <div className="text-[10px] text-[var(--vr-muted)]">
                Expression Bus
              </div>
            </div>

            <TouchFader
              value={masterSwell}
              min={0}
              max={127}
              onChange={setMasterSwell}
              accent="amber"
              heightClass="h-40"
              ariaLabel="Master Swell Expression"
            />

            <div className="w-full grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setMasterSwell(64)}
                className="min-h-[44px] rounded-lg border border-[var(--vr-border)] bg-[var(--vr-panel)] text-[11px] font-mono font-bold text-[var(--vr-muted)] hover:text-white cursor-pointer"
              >
                50%
              </button>
              <button
                type="button"
                onClick={() => setMasterSwell(127)}
                className="min-h-[44px] rounded-lg border border-[var(--vr-amber)]/40 bg-[var(--vr-amber)]/15 text-[11px] font-mono font-bold text-[var(--vr-amber)] hover:bg-[var(--vr-amber)]/25 cursor-pointer"
              >
                MAX
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ZONE 3: LIVE TWEAK STRIP (Big Toggles + Compact Drawbars + Quick Synth) */}
      <section aria-label="Live Tweak Strip" className="space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--vr-muted)]">
          3 • Live Tweak Strip
        </h2>

        {/* Big Tactile Stage Toggles */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {/* Rotary Slow/Fast */}
          <button
            type="button"
            onClick={() => setOrganParam('rotarySpeed', organ.rotarySpeed === 1 ? 0 : 1)}
            aria-pressed={organ.rotarySpeed === 1}
            className={`min-h-[56px] px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-2 transition-all cursor-pointer ${
              organ.rotarySpeed === 1
                ? 'border-[var(--vr-red)] bg-[var(--vr-red)]/15 text-white'
                : 'border-[var(--vr-border)] bg-[var(--vr-panel)] text-[var(--vr-text)] hover:border-zinc-500'
            }`}
          >
            <span className="flex items-center gap-2 text-left">
              <Disc3
                className={`h-5 w-5 shrink-0 ${
                  organ.rotarySpeed === 1 ? 'text-[var(--vr-red)] animate-spin' : 'text-[var(--vr-muted)]'
                }`}
                aria-hidden="true"
              />
              <span>
                <span className="block text-xs font-bold uppercase">Rotary</span>
                <span className="block text-[11px] font-mono text-[var(--vr-amber)]">
                  {organ.rotarySpeed === 1 ? 'FAST' : 'SLOW'}
                </span>
              </span>
            </span>
            <span
              className={`h-3 w-3 rounded-full shrink-0 ${
                organ.rotarySpeed === 1
                  ? 'bg-[var(--vr-red)] shadow-[0_0_8px_var(--vr-red)]'
                  : 'bg-zinc-600'
              }`}
              aria-hidden="true"
            />
          </button>

          {/* Rotary Brake */}
          <button
            type="button"
            onClick={() => setOrganParam('rotaryBrake', !organ.rotaryBrake)}
            aria-pressed={organ.rotaryBrake}
            className={`min-h-[56px] px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-2 transition-all cursor-pointer ${
              organ.rotaryBrake
                ? 'border-[var(--vr-amber)] bg-[var(--vr-amber)]/15 text-[var(--vr-amber)]'
                : 'border-[var(--vr-border)] bg-[var(--vr-panel)] text-[var(--vr-text)] hover:border-zinc-500'
            }`}
          >
            <span className="flex items-center gap-2 text-left">
              <PauseOctagon className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>
                <span className="block text-xs font-bold uppercase">Brake</span>
                <span className="block text-[11px] font-mono">
                  {organ.rotaryBrake ? 'STOPPED' : 'OFF'}
                </span>
              </span>
            </span>
            <span
              className={`h-3 w-3 rounded-full shrink-0 ${
                organ.rotaryBrake
                  ? 'bg-[var(--vr-amber)] shadow-[0_0_8px_var(--vr-amber)]'
                  : 'bg-zinc-600'
              }`}
              aria-hidden="true"
            />
          </button>

          {/* Overdrive */}
          <button
            type="button"
            onClick={handleToggleOverdrive}
            aria-pressed={overdriveActive}
            className={`min-h-[56px] px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-2 transition-all cursor-pointer ${
              overdriveActive
                ? 'border-[var(--vr-red)] bg-[var(--vr-red)]/15 text-white'
                : 'border-[var(--vr-border)] bg-[var(--vr-panel)] text-[var(--vr-text)] hover:border-zinc-500'
            }`}
          >
            <span className="flex items-center gap-2 text-left">
              <Flame
                className={`h-5 w-5 shrink-0 ${
                  overdriveActive ? 'text-[var(--vr-red)]' : 'text-[var(--vr-muted)]'
                }`}
                aria-hidden="true"
              />
              <span>
                <span className="block text-xs font-bold uppercase">Overdrive</span>
                <span className="block text-[11px] font-mono tabular-nums text-[var(--vr-amber)]">
                  {overdriveActive ? `ON • ${effects.overdriveLevel}` : 'OFF'}
                </span>
              </span>
            </span>
            <span
              className={`h-3 w-3 rounded-full shrink-0 ${
                overdriveActive
                  ? 'bg-[var(--vr-red)] shadow-[0_0_8px_var(--vr-red)]'
                  : 'bg-zinc-600'
              }`}
              aria-hidden="true"
            />
          </button>

          {/* MFX */}
          <button
            type="button"
            onClick={() => setEffectParam('mfxSwitch', !effects.mfxSwitch)}
            aria-pressed={effects.mfxSwitch}
            className={`min-h-[56px] px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-2 transition-all cursor-pointer ${
              effects.mfxSwitch
                ? 'border-sky-400 bg-sky-500/15 text-sky-100'
                : 'border-[var(--vr-border)] bg-[var(--vr-panel)] text-[var(--vr-text)] hover:border-zinc-500'
            }`}
          >
            <span className="flex items-center gap-2 text-left">
              <Sparkles
                className={`h-5 w-5 shrink-0 ${
                  effects.mfxSwitch ? 'text-sky-400' : 'text-[var(--vr-muted)]'
                }`}
                aria-hidden="true"
              />
              <span>
                <span className="block text-xs font-bold uppercase">MFX</span>
                <span className="block text-[11px] font-mono">
                  {effects.mfxSwitch ? 'ON' : 'OFF'}
                </span>
              </span>
            </span>
            <span
              className={`h-3 w-3 rounded-full shrink-0 ${
                effects.mfxSwitch
                  ? 'bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.85)]'
                  : 'bg-zinc-600'
              }`}
              aria-hidden="true"
            />
          </button>

          {/* Local Control ON/OFF */}
          <button
            type="button"
            onClick={() => setLocalControl(!localControlOn)}
            aria-pressed={localControlOn}
            className={`min-h-[56px] px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-2 transition-all cursor-pointer col-span-2 sm:col-span-1 ${
              localControlOn
                ? 'border-emerald-500 bg-emerald-500/15 text-emerald-100'
                : 'border-[var(--vr-border)] bg-[var(--vr-panel)] text-[var(--vr-text)] hover:border-zinc-500'
            }`}
          >
            <span className="flex items-center gap-2 text-left">
              <Radio
                className={`h-5 w-5 shrink-0 ${
                  localControlOn ? 'text-emerald-400' : 'text-[var(--vr-muted)]'
                }`}
                aria-hidden="true"
              />
              <span>
                <span className="block text-xs font-bold uppercase">Local Ctrl</span>
                <span className="block text-[11px] font-mono">
                  {localControlOn ? 'LOCAL ON' : 'LOCAL OFF'}
                </span>
              </span>
            </span>
            <span
              className={`h-3 w-3 rounded-full shrink-0 ${
                localControlOn
                  ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.85)]'
                  : 'bg-zinc-600'
              }`}
              aria-hidden="true"
            />
          </button>
        </div>

        {/* Compact Drawbars + Quick Synth Controls */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-7">
            <DrawbarBank compact />
          </div>

          <div className="lg:col-span-5 rounded-xl border border-[var(--vr-border)] bg-[var(--vr-panel)] p-3 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--vr-text)]">
                Quick Synth
              </span>

              {/* Upper / Lower Part Toggle */}
              <div
                className="flex rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)] overflow-hidden"
                role="group"
                aria-label="Synth Part Select"
              >
                {(['upper', 'lower'] as const).map((part) => {
                  const selected = synth.activePart === part;
                  return (
                    <button
                      key={part}
                      type="button"
                      onClick={() => setSynthActivePart(part)}
                      aria-pressed={selected}
                      className={`min-h-[44px] px-3.5 text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[var(--vr-red)] text-white'
                          : 'text-[var(--vr-muted)] hover:text-white'
                      }`}
                    >
                      {part}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <TouchFader
                orientation="horizontal"
                label="Cutoff"
                value={activePartial.cutoff}
                min={0}
                max={127}
                accent="amber"
                onChange={(v) => setSynthPartialParam('cutoff', v)}
              />
              <TouchFader
                orientation="horizontal"
                label="Resonance"
                value={activePartial.resonance}
                min={0}
                max={127}
                accent="red"
                onChange={(v) => setSynthPartialParam('resonance', v)}
              />
              <TouchFader
                orientation="horizontal"
                label="Attack"
                value={activePartial.attack}
                min={0}
                max={127}
                accent="sky"
                onChange={(v) => setSynthPartialParam('attack', v)}
              />
              <TouchFader
                orientation="horizontal"
                label="Release"
                value={activePartial.release}
                min={0}
                max={127}
                accent="emerald"
                onChange={(v) => setSynthPartialParam('release', v)}
              />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
