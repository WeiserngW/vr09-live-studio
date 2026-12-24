import { useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Info,
  Lock,
  Music2,
  Plus,
  Radio,
  Save,
  Shield,
  Sliders,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { midiService } from '../midi/midiService';
import {
  MAX_ROUTER_LAYERS,
  remapExpressionValue,
  type ExpressionCurve,
} from '../midi/multiLayerRouter';
import type { LayerConfig, LayerPriority, VoiceMode } from '../midi/types';
import { getToneById, VR09_CHANNEL_ROLES } from '../midi/vr09Tones';
import { useStudioStore } from '../store/useStudioStore';
import { TouchFader } from './TouchFader';

export interface MultiLayerViewProps {
  onPickToneForLayer: (layerId: string) => void;
}

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;
const CHANNELS = Array.from({ length: 16 }, (_, i) => i + 1);
const SOFT_CEILING_OPTIONS: ReadonlyArray<{ label: string; value: number | null }> = [
  { label: 'OFF', value: null },
  { label: '64', value: 64 },
  { label: '84', value: 84 },
  { label: '96', value: 96 },
  { label: '112', value: 112 },
];

const PRIORITY_OPTIONS: ReadonlyArray<{ id: LayerPriority; label: string }> = [
  { id: 'high', label: 'High' },
  { id: 'normal', label: 'Normal' },
  { id: 'background', label: 'Background' },
];

const VOICE_MODE_OPTIONS: ReadonlyArray<{ id: VoiceMode; label: string }> = [
  { id: 'poly', label: 'Poly' },
  { id: 'cap', label: 'Cap' },
  { id: 'mono', label: 'Mono' },
  { id: 'lowest', label: 'Lowest' },
  { id: 'highest', label: 'Highest' },
];

const EXPRESSION_CURVE_OPTIONS: ReadonlyArray<{
  id: ExpressionCurve;
  label: string;
  desc: string;
}> = [
  { id: 'vr09-fix', label: 'VR-09 Fix', desc: 'Smooths VR-09 short-throw pedal' },
  { id: 'linear', label: 'Linear', desc: '1:1 passthrough' },
  { id: 'log', label: 'Log (Fast)', desc: 'Early organ swell' },
  { id: 'exp', label: 'Exp (Late)', desc: 'Gentle late crescendo' },
];

// Visual split bar spans C1 (24) through C7 (96)
const KEY_BAR_MIN = 24;
const KEY_BAR_MAX = 96;
const OCTAVE_MARKERS = [24, 36, 48, 60, 72, 84, 96];

function midiNoteToName(note: number): string {
  const clamped = Math.max(0, Math.min(127, Math.round(note)));
  const name = NOTE_NAMES[clamped % 12];
  const octave = Math.floor(clamped / 12) - 1;
  return `${name}${octave}`;
}

function formatPan(val: number): string {
  if (val === 64) return 'C';
  if (val < 64) return `L${64 - val}`;
  return `R${val - 64}`;
}

type LearnTarget = { layerId: string; bound: 'lowNote' | 'highNote' } | null;

export function MultiLayerView({ onPickToneForLayer }: MultiLayerViewProps) {
  const layers = useStudioStore((s) => s.layers);
  const activeVoiceCount = useStudioStore((s) => s.activeVoiceCount);
  const layerVoiceCounts = useStudioStore((s) => s.layerVoiceCounts);
  const softCeiling = useStudioStore((s) => s.settings.softCeiling);
  const expressionCurve = useStudioStore((s) => s.settings.expressionCurve);
  const expressionMin = useStudioStore((s) => s.settings.expressionMin);
  const expressionMax = useStudioStore((s) => s.settings.expressionMax);
  const updateSettings = useStudioStore((s) => s.updateSettings);
  const localControlOn = useStudioStore((s) => s.localControlOn);

  const setSoftCeiling = useStudioStore((s) => s.setSoftCeiling);
  const setLocalControl = useStudioStore((s) => s.setLocalControl);
  const addLayer = useStudioStore((s) => s.addLayer);
  const removeLayer = useStudioStore((s) => s.removeLayer);
  const updateLayer = useStudioStore((s) => s.updateLayer);
  const setLayerVolume = useStudioStore((s) => s.setLayerVolume);
  const setLayerPan = useStudioStore((s) => s.setLayerPan);
  const toggleLayerMute = useStudioStore((s) => s.toggleLayerMute);
  const toggleLayerEnabled = useStudioStore((s) => s.toggleLayerEnabled);
  const toggleLayerLatch = useStudioStore((s) => s.toggleLayerLatch);
  const saveCurrentAsPreset = useStudioStore((s) => s.saveCurrentAsPreset);

  const [guideOpen, setGuideOpen] = useState(false);
  const [learnTarget, setLearnTarget] = useState<LearnTarget>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [presetName, setPresetName] = useState('');

  // Listen for next incoming MIDI Note On when "Learn Low" or "Learn High" is armed
  useEffect(() => {
    if (!learnTarget) return;

    const unsubscribe = midiService.onMessage((data) => {
      if (data.length < 3) return;
      const status = data[0] & 0xf0;
      const note = data[1] & 0x7f;
      const velocity = data[2] & 0x7f;
      if (status !== 0x90 || velocity === 0) return;

      const targetLayer = useStudioStore
        .getState()
        .layers.find((l) => l.id === learnTarget.layerId);
      if (!targetLayer) {
        setLearnTarget(null);
        return;
      }

      if (learnTarget.bound === 'lowNote') {
        const nextHigh = Math.max(note, targetLayer.highNote);
        updateLayer(targetLayer.id, { lowNote: note, highNote: nextHigh });
      } else {
        const nextLow = Math.min(note, targetLayer.lowNote);
        updateLayer(targetLayer.id, { lowNote: nextLow, highNote: note });
      }
      setLearnTarget(null);
    });

    return unsubscribe;
  }, [learnTarget, updateLayer]);

  const ceilingDenom = softCeiling ?? 128;
  const voicePct = Math.min(100, Math.round((activeVoiceCount / Math.max(1, ceilingDenom)) * 100));
  const meterColorClass =
    voicePct >= 90
      ? 'bg-[var(--vr-red)] shadow-[0_0_10px_rgba(227,38,46,0.7)]'
      : voicePct >= 70
        ? 'bg-[var(--vr-amber)] shadow-[0_0_10px_rgba(245,158,11,0.6)]'
        : 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]';

  const handleSavePreset = () => {
    const trimmed = presetName.trim();
    if (!trimmed) return;
    saveCurrentAsPreset(trimmed, { type: 'multilayer' });
    setPresetName('');
    setSaveOpen(false);
  };

  const applyRangeChange = (layer: LayerConfig, bound: 'lowNote' | 'highNote', rawNote: number) => {
    const clamped = Math.max(0, Math.min(127, Math.round(rawNote)));
    if (bound === 'lowNote') {
      updateLayer(layer.id, {
        lowNote: clamped,
        highNote: Math.max(clamped, layer.highNote),
      });
    } else {
      updateLayer(layer.id, {
        lowNote: Math.min(clamped, layer.lowNote),
        highNote: clamped,
      });
    }
  };

  const applyTransposeDelta = (layer: LayerConfig, nextVal: number) => {
    const clamped = Math.max(-24, Math.min(24, nextVal));
    updateLayer(layer.id, { transpose: clamped });
  };

  return (
    <div className="mx-auto max-w-[1440px] p-3 sm:p-4 space-y-4">
      {/* 1. LIVE VOICE METER & GENTLE POLYPHONY GUARD */}
      <section
        aria-label="Live Voice Meter and Gentle Polyphony Guard"
        className="rounded-xl border border-[var(--vr-border)] bg-[var(--vr-panel)] p-3.5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Shield className="h-4 w-4 text-[var(--vr-amber)] shrink-0" aria-hidden="true" />
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--vr-text)]">
                  Live Voice Meter &amp; Gentle Polyphony Guard
                </h2>
                <span className="rounded bg-black/75 border border-[var(--vr-border)] px-2 py-0.5 text-xs lcd-readout tabular-nums font-bold">
                  {activeVoiceCount} / {ceilingDenom}
                </span>
              </div>
              <p className="text-[11px] text-[var(--vr-muted)] mt-0.5">
                Gently trims oldest sustained Background/Normal voices first while protecting{' '}
                <span className="text-[var(--vr-text)] font-semibold">High</span> priority layers &amp; held fingers.
              </p>
            </div>
          </div>

          {/* Soft Ceiling Selector */}
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Soft Ceiling">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--vr-muted)] mr-1">
              Soft Ceiling:
            </span>
            {SOFT_CEILING_OPTIONS.map((opt) => {
              const selected = softCeiling === opt.value;
              return (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => setSoftCeiling(opt.value)}
                  aria-pressed={selected}
                  className={`min-h-[44px] min-w-[48px] px-2.5 rounded-lg border text-xs font-mono font-bold tabular-nums transition-colors cursor-pointer ${
                    selected
                      ? 'border-[var(--vr-amber)] bg-[var(--vr-amber)]/20 text-[var(--vr-amber)]'
                      : 'border-[var(--vr-border)] bg-[var(--vr-bg)] text-[var(--vr-muted)] hover:text-white hover:border-zinc-500'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Smooth Headroom Bar */}
        <div className="space-y-1">
          <div className="relative h-3 w-full rounded-full bg-black/80 border border-[var(--vr-border)] overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-150 ${meterColorClass}`}
              style={{ width: `${voicePct}%` }}
            />
            {/* 70% & 90% reference ticks */}
            <span
              className="pointer-events-none absolute top-0 bottom-0 left-[70%] w-px bg-[var(--vr-amber)]/50"
              aria-hidden="true"
            />
            <span
              className="pointer-events-none absolute top-0 bottom-0 left-[90%] w-px bg-[var(--vr-red)]/60"
              aria-hidden="true"
            />
          </div>
          <div className="flex justify-between text-[10px] font-mono tabular-nums text-[var(--vr-muted)]">
            <span>0</span>
            <span>Headroom {voicePct}%</span>
            <span>{softCeiling !== null ? `Soft Guard ${softCeiling}` : 'VR-09 Max 128'}</span>
          </div>
        </div>
      </section>

      {/* 1B. SOFTWARE EXPRESSION PEDAL CURVE FIX (CC 11) */}
      <section
        aria-label="Expression Pedal Curve Fix"
        className="rounded-xl border border-[var(--vr-border)] bg-[var(--vr-panel)] p-3.5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-[var(--vr-amber)]">
              Expression Pedal Curve Fix (CC 11)
            </h2>
            <p className="text-[11px] text-[var(--vr-muted)]">
              Remaps VR-09 short-throw expression pedals in software — smooth swells with no resistor mod.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {EXPRESSION_CURVE_OPTIONS.map((opt) => {
              const active = expressionCurve === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updateSettings({ expressionCurve: opt.id })}
                  title={opt.desc}
                  aria-pressed={active}
                  className={`min-h-[40px] px-3 rounded-lg border text-xs font-bold transition-colors cursor-pointer ${
                    active
                      ? 'border-[var(--vr-amber)] bg-[var(--vr-amber)]/20 text-[var(--vr-amber)]'
                      : 'border-[var(--vr-border)] bg-[var(--vr-bg)] text-[var(--vr-muted)] hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-center">
          <TouchFader
            orientation="horizontal"
            label="MIN FLOOR"
            value={expressionMin}
            min={0}
            max={96}
            accent="emerald"
            onChange={(v) => updateSettings({ expressionMin: Math.min(v, expressionMax) })}
          />
          <TouchFader
            orientation="horizontal"
            label="MAX CEILING"
            value={expressionMax}
            min={32}
            max={127}
            accent="amber"
            onChange={(v) => updateSettings({ expressionMax: Math.max(v, expressionMin) })}
          />
          <div className="rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)] px-3 py-2 flex items-center justify-between text-[11px] font-mono">
            <span className="text-[var(--vr-muted)]">50% Pedal →</span>
            <span className="lcd-readout font-bold tabular-nums">
              CC11 = {remapExpressionValue(64, expressionCurve, expressionMin, expressionMax)}
            </span>
          </div>
        </div>
      </section>

      {/* 2. VR-09 MIDI IN MODE 2 HELPER BANNER + ACTION BAR */}
      <section className="rounded-xl border border-[var(--vr-border)] bg-[var(--vr-panel)] p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setGuideOpen((v) => !v)}
              aria-expanded={guideOpen}
              className="min-h-[44px] px-3 rounded-lg border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 text-sky-200 text-xs font-semibold flex items-center gap-2 cursor-pointer"
            >
              <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>VR-09 MIDI In Mode 2 Guide</span>
              {guideOpen ? (
                <ChevronUp className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setLocalControl(!localControlOn)}
              aria-pressed={localControlOn}
              className={`min-h-[44px] px-3.5 rounded-lg border text-xs font-bold uppercase tracking-wider flex items-center gap-2 transition-colors cursor-pointer ${
                localControlOn
                  ? 'border-[var(--vr-amber)] bg-[var(--vr-amber)]/15 text-[var(--vr-amber)]'
                  : 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200'
              }`}
            >
              <Radio className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Local Control: {localControlOn ? 'ON' : 'OFF'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!saveOpen ? (
              <button
                type="button"
                onClick={() => setSaveOpen(true)}
                className="min-h-[44px] px-3.5 rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)] hover:border-[var(--vr-amber)] hover:text-[var(--vr-amber)] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="h-4 w-4" aria-hidden="true" />
                <span>Save as Preset</span>
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5">
                <input
                  type="text"
                  value={presetName}
                  onChange={(e) => setPresetName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSavePreset();
                    if (e.key === 'Escape') setSaveOpen(false);
                  }}
                  placeholder="Preset name..."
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
                  className="min-h-[44px] min-w-[44px] rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)] flex items-center justify-center text-[var(--vr-muted)] hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => addLayer()}
              disabled={layers.length >= MAX_ROUTER_LAYERS}
              className="min-h-[48px] px-4 rounded-lg bg-[var(--vr-red)] hover:bg-[#f02e36] disabled:opacity-40 text-white text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>
                Add Layer ({layers.length}/{MAX_ROUTER_LAYERS})
              </span>
            </button>
          </div>
        </div>

        {guideOpen && (
          <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 p-3 text-xs text-sky-100/90 space-y-1.5 leading-relaxed">
            <p>
              Set your VR-09 to <strong>MENU → MIDI → MIDI In Mode = Mode 2</strong>. In Mode 2, the VR-09
              exposes independent sound engines per channel: <strong>Ch 4 (Upper)</strong>,{' '}
              <strong>Ch 3 (Lower)</strong>, <strong>Ch 1 (Piano Dual)</strong>,{' '}
              <strong>Ch 2 (Pedal)</strong>, <strong>Ch 11 (Drum)</strong>, and{' '}
              <strong>Ch 5–10 / 12–15 (GM2)</strong>.
            </p>
            <p>
              Keep <strong>Local Control OFF</strong> while playing Multi-Layer stacks so your keyboard routes
              solely through this studio without double-triggering notes.
            </p>
          </div>
        )}
      </section>

      {/* 3. LAYER CARDS */}
      {layers.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--vr-border)] bg-[var(--vr-panel)] p-10 text-center space-y-3">
          <Sliders className="h-8 w-8 mx-auto text-[var(--vr-muted)] opacity-60" aria-hidden="true" />
          <p className="text-sm text-[var(--vr-muted)]">
            No routing layers active. Click <strong>Add Layer</strong> to build a custom split or stack.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {layers.map((layer) => {
            const voiceCount = layerVoiceCounts[layer.id] ?? 0;
            const tone = getToneById(layer.toneId);
            const isLearningLow =
              learnTarget?.layerId === layer.id && learnTarget.bound === 'lowNote';
            const isLearningHigh =
              learnTarget?.layerId === layer.id && learnTarget.bound === 'highNote';
            const isConfirmingDelete = confirmDeleteId === layer.id;

            const barLowClamped = Math.max(KEY_BAR_MIN, Math.min(KEY_BAR_MAX, layer.lowNote));
            const barHighClamped = Math.max(KEY_BAR_MIN, Math.min(KEY_BAR_MAX, layer.highNote));
            const rangeSpan = KEY_BAR_MAX - KEY_BAR_MIN;
            const leftPct = ((barLowClamped - KEY_BAR_MIN) / rangeSpan) * 100;
            const widthPct = Math.max(
              2,
              ((Math.max(barLowClamped, barHighClamped) - barLowClamped) / rangeSpan) * 100,
            );

            return (
              <article
                key={layer.id}
                className={`rounded-xl border p-3.5 space-y-3.5 transition-colors ${
                  !layer.enabled || layer.muted
                    ? 'border-[var(--vr-border)] bg-[var(--vr-panel)]/70 opacity-80'
                    : voiceCount > 0
                      ? 'border-emerald-500/50 bg-[var(--vr-panel)] shadow-[0_0_16px_rgba(16,185,129,0.08)]'
                      : 'border-[var(--vr-border)] bg-[var(--vr-panel)]'
                }`}
              >
                {/* Card Header: Enable, Mute, Name, Channel, Tone Pill, Delete */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleLayerEnabled(layer.id)}
                    aria-pressed={layer.enabled}
                    aria-label={layer.enabled ? `Disable ${layer.name}` : `Enable ${layer.name}`}
                    className={`min-h-[44px] min-w-[48px] px-2.5 rounded-lg border text-xs font-extrabold uppercase tracking-wider cursor-pointer ${
                      layer.enabled
                        ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                        : 'border-[var(--vr-border)] bg-[var(--vr-bg)] text-[var(--vr-muted)]'
                    }`}
                  >
                    {layer.enabled ? 'ON' : 'OFF'}
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleLayerMute(layer.id)}
                    aria-pressed={layer.muted}
                    aria-label={layer.muted ? `Unmute ${layer.name}` : `Mute ${layer.name}`}
                    className={`min-h-[44px] min-w-[44px] px-2.5 rounded-lg border flex items-center justify-center gap-1 text-xs font-bold cursor-pointer ${
                      layer.muted
                        ? 'border-[var(--vr-red)] bg-[var(--vr-red)]/20 text-red-200'
                        : 'border-[var(--vr-border)] bg-[var(--vr-bg)] text-[var(--vr-muted)] hover:text-white'
                    }`}
                  >
                    {layer.muted ? (
                      <VolumeX className="h-4 w-4 text-[var(--vr-red)]" aria-hidden="true" />
                    ) : (
                      <Volume2 className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span className="sr-only sm:not-sr-only">
                      {layer.muted ? 'MUTE' : 'AUD'}
                    </span>
                  </button>

                  <input
                    type="text"
                    value={layer.name}
                    onChange={(e) => updateLayer(layer.id, { name: e.target.value })}
                    aria-label="Layer Name"
                    className="flex-1 min-w-[140px] min-h-[44px] px-3 rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)] text-sm font-bold text-[var(--vr-text)] focus:border-[var(--vr-amber)] focus:outline-none"
                  />

                  <span
                    className="rounded bg-black/75 border border-[var(--vr-border)] px-2 py-1 text-xs lcd-readout tabular-nums"
                    title={`Active voices on ${layer.name}`}
                  >
                    {voiceCount}v
                  </span>

                  {/* Confirmation Guard for Layer Delete */}
                  {!isConfirmingDelete ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(layer.id)}
                      aria-label={`Delete layer ${layer.name}`}
                      className="min-h-[44px] min-w-[44px] rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)] hover:border-[var(--vr-red)] hover:text-red-300 flex items-center justify-center text-[var(--vr-muted)] cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  ) : (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          removeLayer(layer.id);
                          setConfirmDeleteId(null);
                        }}
                        className="min-h-[44px] px-2.5 rounded-lg bg-[var(--vr-red)] text-white text-xs font-bold cursor-pointer"
                      >
                        Delete?
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        aria-label="Cancel delete"
                        className="min-h-[44px] min-w-[44px] rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)] flex items-center justify-center text-[var(--vr-muted)] hover:text-white cursor-pointer"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Channel Selector + Assigned Tone Pill (Jumps to Tone Finder) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--vr-muted)]">
                      MIDI Channel (Mode 2 Role)
                    </span>
                    <select
                      value={layer.channel}
                      onChange={(e) => updateLayer(layer.id, { channel: Number(e.target.value) })}
                      className="w-full min-h-[44px] rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)] px-2.5 text-xs font-semibold text-[var(--vr-text)]"
                    >
                      {CHANNELS.map((ch) => (
                        <option key={ch} value={ch}>
                          Ch {ch} — {VR09_CHANNEL_ROLES[ch]}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="space-y-1">
                    <span className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--vr-muted)]">
                      Assigned Tone
                    </span>
                    <button
                      type="button"
                      onClick={() => onPickToneForLayer(layer.id)}
                      className="w-full min-h-[44px] px-3 rounded-lg border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Music2 className="h-4 w-4 text-sky-300 shrink-0" aria-hidden="true" />
                        <span className="text-xs font-bold text-sky-100 truncate">
                          {tone ? tone.name : layer.toneId}
                        </span>
                      </span>
                      <span className="text-[10px] font-mono uppercase text-sky-300 shrink-0">
                        Pick →
                      </span>
                    </button>
                  </div>
                </div>

                {/* Volume (CC 7) + Pan (CC 10) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)]/70 p-2.5">
                  <TouchFader
                    orientation="horizontal"
                    label="Volume (CC 7)"
                    value={layer.volume}
                    min={0}
                    max={127}
                    accent={layer.latch ? 'amber' : 'red'}
                    muted={layer.muted || !layer.enabled}
                    onChange={(v) => setLayerVolume(layer.id, v)}
                    ariaLabel={`${layer.name} volume`}
                  />
                  <TouchFader
                    orientation="horizontal"
                    label="Pan (CC 10)"
                    value={layer.pan}
                    min={0}
                    max={127}
                    accent="sky"
                    formatValue={formatPan}
                    onChange={(v) => setLayerPan(layer.id, v)}
                    ariaLabel={`${layer.name} pan`}
                  />
                </div>

                {/* Visual Key-Range Split Bar (C1–C7) + Learn Low / Learn High */}
                <div className="rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)]/70 p-2.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--vr-muted)]">
                      Key Range Split
                    </span>
                    <span className="lcd-readout text-xs font-bold tabular-nums">
                      {midiNoteToName(layer.lowNote)} – {midiNoteToName(layer.highNote)}
                    </span>
                  </div>

                  {/* Visual C1–C7 Bar */}
                  <div className="space-y-1">
                    <div className="relative h-6 w-full rounded-md bg-black/85 border border-[var(--vr-border)] overflow-hidden">
                      {OCTAVE_MARKERS.map((m) => {
                        const pos = ((m - KEY_BAR_MIN) / rangeSpan) * 100;
                        return (
                          <span
                            key={m}
                            style={{ left: `${pos}%` }}
                            className="pointer-events-none absolute top-0 bottom-0 w-px bg-zinc-700/70"
                            aria-hidden="true"
                          />
                        );
                      })}
                      <div
                        style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                        className="absolute top-0.5 bottom-0.5 rounded bg-[var(--vr-red)]/80 border border-red-300/70 shadow-[0_0_10px_rgba(227,38,46,0.45)]"
                      />
                    </div>
                    <div className="flex justify-between text-[10px] font-mono text-[var(--vr-muted)]">
                      {OCTAVE_MARKERS.map((m) => (
                        <span key={m}>{midiNoteToName(m)}</span>
                      ))}
                    </div>
                  </div>

                  {/* Low / High Controls + Learn Buttons */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => applyRangeChange(layer, 'lowNote', layer.lowNote - 1)}
                        aria-label="Decrease low note"
                        className="min-h-[44px] min-w-[44px] rounded-lg border border-[var(--vr-border)] bg-[var(--vr-panel)] text-xs font-bold hover:border-zinc-500 cursor-pointer"
                      >
                        -
                      </button>
                      <span className="flex-1 text-center text-xs font-mono tabular-nums text-[var(--vr-text)]">
                        Low: <strong>{midiNoteToName(layer.lowNote)}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => applyRangeChange(layer, 'lowNote', layer.lowNote + 1)}
                        aria-label="Increase low note"
                        className="min-h-[44px] min-w-[44px] rounded-lg border border-[var(--vr-border)] bg-[var(--vr-panel)] text-xs font-bold hover:border-zinc-500 cursor-pointer"
                      >
                        +
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setLearnTarget(
                            isLearningLow ? null : { layerId: layer.id, bound: 'lowNote' },
                          )
                        }
                        aria-pressed={isLearningLow}
                        className={`min-h-[44px] px-2.5 rounded-lg border text-[11px] font-bold uppercase tracking-wider cursor-pointer ${
                          isLearningLow
                            ? 'border-[var(--vr-amber)] bg-[var(--vr-amber)]/20 text-[var(--vr-amber)] animate-pulse'
                            : 'border-[var(--vr-border)] bg-[var(--vr-panel)] text-[var(--vr-muted)] hover:text-white'
                        }`}
                      >
                        {isLearningLow ? 'Hit Key...' : 'Learn Low'}
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => applyRangeChange(layer, 'highNote', layer.highNote - 1)}
                        aria-label="Decrease high note"
                        className="min-h-[44px] min-w-[44px] rounded-lg border border-[var(--vr-border)] bg-[var(--vr-panel)] text-xs font-bold hover:border-zinc-500 cursor-pointer"
                      >
                        -
                      </button>
                      <span className="flex-1 text-center text-xs font-mono tabular-nums text-[var(--vr-text)]">
                        High: <strong>{midiNoteToName(layer.highNote)}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => applyRangeChange(layer, 'highNote', layer.highNote + 1)}
                        aria-label="Increase high note"
                        className="min-h-[44px] min-w-[44px] rounded-lg border border-[var(--vr-border)] bg-[var(--vr-panel)] text-xs font-bold hover:border-zinc-500 cursor-pointer"
                      >
                        +
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setLearnTarget(
                            isLearningHigh ? null : { layerId: layer.id, bound: 'highNote' },
                          )
                        }
                        aria-pressed={isLearningHigh}
                        className={`min-h-[44px] px-2.5 rounded-lg border text-[11px] font-bold uppercase tracking-wider cursor-pointer ${
                          isLearningHigh
                            ? 'border-[var(--vr-amber)] bg-[var(--vr-amber)]/20 text-[var(--vr-amber)] animate-pulse'
                            : 'border-[var(--vr-border)] bg-[var(--vr-panel)] text-[var(--vr-muted)] hover:text-white'
                        }`}
                      >
                        {isLearningHigh ? 'Hit Key...' : 'Learn High'}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Octave/Transpose + Velocity Range */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Transpose (-24..+24) */}
                  <div className="rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)]/70 p-2.5 space-y-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold uppercase tracking-wider text-[var(--vr-muted)]">
                        Octave / Transpose
                      </span>
                      <span className="lcd-readout font-bold tabular-nums">
                        {layer.transpose > 0 ? `+${layer.transpose}` : layer.transpose} st
                      </span>
                    </div>
                    <div className="grid grid-cols-5 gap-1">
                      {[
                        { label: '-1 Oct', next: layer.transpose - 12 },
                        { label: '-1', next: layer.transpose - 1 },
                        { label: '0', next: 0 },
                        { label: '+1', next: layer.transpose + 1 },
                        { label: '+1 Oct', next: layer.transpose + 12 },
                      ].map((btn) => (
                        <button
                          key={btn.label}
                          type="button"
                          onClick={() => applyTransposeDelta(layer, btn.next)}
                          className={`min-h-[44px] rounded-lg border text-[11px] font-mono font-bold cursor-pointer ${
                            btn.label === '0' && layer.transpose === 0
                              ? 'border-[var(--vr-amber)]/50 bg-[var(--vr-amber)]/15 text-[var(--vr-amber)]'
                              : 'border-[var(--vr-border)] bg-[var(--vr-panel)] text-[var(--vr-text)] hover:border-zinc-500'
                          }`}
                        >
                          {btn.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Velocity Range */}
                  <div className="rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)]/70 p-2.5 space-y-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold uppercase tracking-wider text-[var(--vr-muted)]">
                        Velocity Window
                      </span>
                      <span className="lcd-readout font-bold tabular-nums">
                        {layer.velMin} – {layer.velMax}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="flex items-center justify-between gap-1.5 text-xs">
                        <span className="text-[var(--vr-muted)]">Min</span>
                        <input
                          type="number"
                          min={1}
                          max={127}
                          value={layer.velMin}
                          onChange={(e) => {
                            const v = Math.max(1, Math.min(127, Number(e.target.value) || 1));
                            updateLayer(layer.id, {
                              velMin: v,
                              velMax: Math.max(v, layer.velMax),
                            });
                          }}
                          className="w-20 min-h-[44px] rounded-lg border border-[var(--vr-border)] bg-[var(--vr-panel)] px-2 text-center font-mono tabular-nums text-[var(--vr-text)]"
                        />
                      </label>
                      <label className="flex items-center justify-between gap-1.5 text-xs">
                        <span className="text-[var(--vr-muted)]">Max</span>
                        <input
                          type="number"
                          min={1}
                          max={127}
                          value={layer.velMax}
                          onChange={(e) => {
                            const v = Math.max(1, Math.min(127, Number(e.target.value) || 127));
                            updateLayer(layer.id, {
                              velMin: Math.min(v, layer.velMin),
                              velMax: v,
                            });
                          }}
                          className="w-20 min-h-[44px] rounded-lg border border-[var(--vr-border)] bg-[var(--vr-panel)] px-2 text-center font-mono tabular-nums text-[var(--vr-text)]"
                        />
                      </label>
                    </div>
                  </div>
                </div>

                {/* Gentle Polyphony Guard Per-Layer: Priority + Voice Mode */}
                <div className="rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)]/70 p-2.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--vr-muted)]">
                      Priority
                    </span>
                    <div className="flex items-center gap-1.5">
                      {PRIORITY_OPTIONS.map((opt) => {
                        const active = layer.priority === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => updateLayer(layer.id, { priority: opt.id })}
                            aria-pressed={active}
                            className={`min-h-[44px] px-3 rounded-lg border text-xs font-bold cursor-pointer ${
                              active
                                ? opt.id === 'high'
                                  ? 'border-emerald-500 bg-emerald-500/20 text-emerald-200'
                                  : opt.id === 'normal'
                                    ? 'border-sky-500 bg-sky-500/20 text-sky-200'
                                    : 'border-[var(--vr-amber)] bg-[var(--vr-amber)]/20 text-[var(--vr-amber)]'
                                : 'border-[var(--vr-border)] bg-[var(--vr-panel)] text-[var(--vr-muted)] hover:text-white'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--vr-muted)]">
                      Voice Mode
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {VOICE_MODE_OPTIONS.map((opt) => {
                        const active = layer.voiceMode === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => updateLayer(layer.id, { voiceMode: opt.id })}
                            aria-pressed={active}
                            className={`min-h-[44px] px-2.5 rounded-lg border text-xs font-bold cursor-pointer ${
                              active
                                ? 'border-[var(--vr-red)] bg-[var(--vr-red)]/20 text-white'
                                : 'border-[var(--vr-border)] bg-[var(--vr-panel)] text-[var(--vr-muted)] hover:text-white'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}

                      {layer.voiceMode === 'cap' && (
                        <label className="flex items-center gap-1.5 pl-1 text-xs">
                          <span className="text-[var(--vr-muted)]">Max:</span>
                          <input
                            type="number"
                            min={1}
                            max={32}
                            value={layer.voiceCap}
                            onChange={(e) =>
                              updateLayer(layer.id, {
                                voiceCap: Math.max(1, Math.min(32, Number(e.target.value) || 1)),
                              })
                            }
                            aria-label="Voice Cap Limit"
                            className="w-16 min-h-[44px] rounded-lg border border-[var(--vr-amber)] bg-[var(--vr-panel)] px-2 text-center font-mono tabular-nums text-[var(--vr-amber)] font-bold"
                          />
                        </label>
                      )}
                    </div>
                  </div>
                </div>

                {/* Latch / Hold + Controller Pass-Through Pills */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => toggleLayerLatch(layer.id)}
                    aria-pressed={layer.latch}
                    className={`min-h-[44px] px-3 rounded-lg border text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer ${
                      layer.latch
                        ? 'border-[var(--vr-amber)] bg-[var(--vr-amber)]/20 text-[var(--vr-amber)]'
                        : 'border-[var(--vr-border)] bg-[var(--vr-bg)] text-[var(--vr-muted)] hover:text-white'
                    }`}
                  >
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{layer.latch ? 'LATCH ON' : 'Latch'}</span>
                  </button>

                  {(
                    [
                      { key: 'passSustain', label: 'Sustain' },
                      { key: 'passSwell', label: 'Swell' },
                      { key: 'passPitchBend', label: 'Pitch Bend' },
                      { key: 'passMod', label: 'Mod' },
                    ] as const
                  ).map((ctrl) => {
                    const active = layer[ctrl.key];
                    return (
                      <button
                        key={ctrl.key}
                        type="button"
                        onClick={() => updateLayer(layer.id, { [ctrl.key]: !active })}
                        aria-pressed={active}
                        className={`min-h-[44px] px-3 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                          active
                            ? 'border-sky-500/60 bg-sky-500/15 text-sky-200'
                            : 'border-[var(--vr-border)] bg-[var(--vr-bg)] text-[var(--vr-muted)] hover:text-white'
                        }`}
                      >
                        {ctrl.label}
                      </button>
                    );
                  })}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
