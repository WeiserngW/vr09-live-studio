import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Drum,
  Lock,
  Music2,
  Play,
  Plus,
  Power,
  Search,
  Shield,
  Square,
  Volume2,
  VolumeX,
  Waves,
  X,
  Zap,
} from 'lucide-react';
import {
  VR09_DRUM_CHANNEL,
  VR09_DRUM_GROOVES,
  VR09_DRUM_PADS,
  getGrooveStepHits,
} from '../midi/drumGrooves';
import type { LayerConfig, VoiceMode } from '../midi/types';
import { VR09_TONES } from '../midi/vr09Tones';
import { useStudioStore } from '../store/useStudioStore';
import { HardwareMonitorStrip } from './HardwareMonitorStrip';
import { TouchFader } from './TouchFader';

export interface MasterViewProps {
  onPickToneForLayer: (layerId: string) => void;
}

const ORGAN_QUICK_TONES = [
  { id: 'vr09-organ-jazz', label: 'Jazz B3' },
  { id: 'vr09-organ-rock', label: 'Rock B3' },
  { id: 'vr09-organ-full-drawbars', label: 'Full 888' },
  { id: 'vr09-organ-gospel', label: 'Gospel' },
  { id: 'vr09-organ-transistor-f', label: 'Farfisa' },
  { id: 'vr09-organ-pipe-full', label: 'Pipe' },
];

const PIANO_QUICK_TONES = [
  { id: 'vr09-piano-concert', label: 'Concert' },
  { id: 'vr09-piano-bright', label: 'Bright' },
  { id: 'vr09-piano-upright', label: 'Upright' },
  { id: 'vr09-ep-60s-tine', label: '60s EP' },
  { id: 'vr09-ep-wurly', label: 'Wurly' },
  { id: 'vr09-ep-clav-d6', label: 'Clav D6' },
];

const SYNTH_QUICK_TONES = [
  { id: 'vr09-pad-warm', label: 'Warm Pad' },
  { id: 'vr09-pad-jp8', label: 'JP-8 Pad' },
  { id: 'vr09-str-slow', label: 'Strings' },
  { id: 'vr09-brass-pop', label: 'Brass' },
  { id: 'vr09-lead-saw', label: 'Saw Lead' },
  { id: 'vr09-bass-synth-sub', label: 'Sub Bass' },
];

const DRUM_KITS = VR09_TONES.filter((t) => t.engine === 'drum');
const findToneById = (id: string) => VR09_TONES.find((t) => t.id === id);
const VOICE_MODE_CYCLE: readonly VoiceMode[] = ['poly', 'lowest', 'highest', 'mono'];

function findSectionLayer(
  layers: LayerConfig[],
  section: 'organ' | 'piano' | 'synth',
): LayerConfig | undefined {
  const byCategory = layers.find((layer) => {
    const tone = findToneById(layer.toneId);
    if (!tone) return false;
    if (section === 'organ') return tone.category === 'Organ';
    if (section === 'piano') return tone.category === 'Piano' || tone.category === 'E.Piano';
    return (
      tone.category === 'Synth Pad' ||
      tone.category === 'Synth Lead' ||
      tone.category === 'Strings' ||
      tone.category === 'Brass' ||
      tone.category === 'Bass' ||
      tone.category === 'GM2'
    );
  });
  if (byCategory) return byCategory;

  const fallbackChannel = section === 'organ' ? 4 : section === 'piano' ? 1 : 3;
  return layers.find((l) => l.channel === fallbackChannel);
}

function formatOctave(transpose: number): string {
  const oct = Math.round(transpose / 12);
  if (oct === 0) return '0 OCT';
  return oct > 0 ? `+${oct} OCT` : `${oct} OCT`;
}

export function MasterView({ onPickToneForLayer }: MasterViewProps) {
  const layers = useStudioStore((s) => s.layers);
  const presets = useStudioStore((s) => s.presets);
  const activePresetId = useStudioStore((s) => s.activePresetId);
  const recallPreset = useStudioStore((s) => s.recallPreset);
  const saveCurrentAsPreset = useStudioStore((s) => s.saveCurrentAsPreset);
  const addLayer = useStudioStore((s) => s.addLayer);
  const updateLayer = useStudioStore((s) => s.updateLayer);
  const setLayerVolume = useStudioStore((s) => s.setLayerVolume);
  const toggleLayerMute = useStudioStore((s) => s.toggleLayerMute);
  const toggleLayerLatch = useStudioStore((s) => s.toggleLayerLatch);
  const masterSwell = useStudioStore((s) => s.masterSwell);
  const setMasterSwell = useStudioStore((s) => s.setMasterSwell);
  const activeVoiceCount = useStudioStore((s) => s.activeVoiceCount);
  const settings = useStudioStore((s) => s.settings);
  const bpm = useStudioStore((s) => s.bpm);

  const organ = useStudioStore((s) => s.organ);
  const synth = useStudioStore((s) => s.synth);
  const setSynthPartialParam = useStudioStore((s) => s.setSynthPartialParam);

  const triggerChannelNote = useStudioStore((s) => s.triggerChannelNote);
  const releaseChannelNote = useStudioStore((s) => s.releaseChannelNote);
  const sendChannelTone = useStudioStore((s) => s.sendChannelTone);
  const sendChannelVolume = useStudioStore((s) => s.sendChannelVolume);

  // Drum zone local state (targets VR-09 MIDI In Mode 2 Ch 11 directly)
  const [drumEnabled, setDrumEnabled] = useState(true);
  const [drumKitId, setDrumKitId] = useState(DRUM_KITS[0]?.id ?? 'vr09-drum-standard');
  const [drumVolume, setDrumVolume] = useState(104);
  const [grooveId, setGrooveId] = useState(VR09_DRUM_GROOVES[0].id);
  const [groovePlaying, setGroovePlaying] = useState(false);
  const [grooveStep, setGrooveStep] = useState(0);
  const [activePadId, setActivePadId] = useState<string | null>(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [presetName, setPresetName] = useState('');

  const grooveStepRef = useRef(0);
  const grooveIdRef = useRef(grooveId);
  const drumEnabledRef = useRef(drumEnabled);
  grooveIdRef.current = grooveId;
  drumEnabledRef.current = drumEnabled;

  // Live 16th-note groove sequencer synced to TopBar BPM
  useEffect(() => {
    if (!groovePlaying) return;
    const stepMs = Math.max(45, Math.round((60_000 / Math.max(40, bpm)) / 4));
    grooveStepRef.current = 0;

    const fireStep = () => {
      const idx = grooveStepRef.current;
      setGrooveStep(idx);
      if (drumEnabledRef.current) {
        const hits = getGrooveStepHits(grooveIdRef.current, idx);
        for (const hit of hits) {
          triggerChannelNote(VR09_DRUM_CHANNEL, hit.note, hit.velocity);
          window.setTimeout(() => releaseChannelNote(VR09_DRUM_CHANNEL, hit.note), 60);
        }
      }
      grooveStepRef.current = (idx + 1) % 16;
    };

    fireStep();
    const timer = window.setInterval(fireStep, stepMs);
    return () => window.clearInterval(timer);
  }, [groovePlaying, bpm, triggerChannelNote, releaseChannelNote]);

  const organLayer = useMemo(() => findSectionLayer(layers, 'organ'), [layers]);
  const pianoLayer = useMemo(() => findSectionLayer(layers, 'piano'), [layers]);
  const synthLayer = useMemo(() => findSectionLayer(layers, 'synth'), [layers]);
  const extraLayers = useMemo(() => {
    const usedIds = new Set(
      [organLayer?.id, pianoLayer?.id, synthLayer?.id].filter(Boolean) as string[],
    );
    return layers.filter((l) => !usedIds.has(l.id));
  }, [layers, organLayer, pianoLayer, synthLayer]);

  const handleSavePreset = () => {
    const trimmed = presetName.trim();
    if (!trimmed) return;
    saveCurrentAsPreset(trimmed);
    setPresetName('');
    setSaveOpen(false);
  };

  const organActive = Boolean(organLayer && organLayer.enabled && !organLayer.muted);
  const pianoActive = Boolean(pianoLayer && pianoLayer.enabled && !pianoLayer.muted);
  const synthActive = Boolean(synthLayer && synthLayer.enabled && !synthLayer.muted);

  const activeSynthPartial =
    synth.activePartial === 'all'
      ? synth.partials[0]
      : synth.partials[synth.activePartial - 1];

  const ensureSectionLayer = (
    section: 'organ' | 'piano' | 'synth',
    toneIdOverride?: string,
  ): LayerConfig | null => {
    const existing =
      section === 'organ' ? organLayer : section === 'piano' ? pianoLayer : synthLayer;
    if (existing) {
      if (toneIdOverride) {
        updateLayer(existing.id, { toneId: toneIdOverride, enabled: true, muted: false });
      }
      return existing;
    }

    if (section === 'organ') {
      return addLayer({
        name: 'Organ',
        channel: 4,
        toneId: toneIdOverride ?? 'vr09-organ-rock',
        volume: 105,
        priority: 'high',
        passSustain: false,
        passSwell: true,
      });
    }
    if (section === 'piano') {
      return addLayer({
        name: 'Piano',
        channel: 1,
        toneId: toneIdOverride ?? 'vr09-piano-concert',
        volume: 112,
        priority: 'high',
        passSustain: true,
        passSwell: false,
      });
    }
    return addLayer({
      name: 'Synth',
      channel: 3,
      toneId: toneIdOverride ?? 'vr09-pad-warm',
      volume: 92,
      priority: 'background',
      passSustain: false,
      passSwell: true,
    });
  };

  const toggleSectionPower = (section: 'organ' | 'piano' | 'synth') => {
    const existing =
      section === 'organ' ? organLayer : section === 'piano' ? pianoLayer : synthLayer;
    if (!existing) {
      ensureSectionLayer(section);
      return;
    }
    if (!existing.enabled) {
      updateLayer(existing.id, { enabled: true, muted: false });
    } else {
      toggleLayerMute(existing.id);
    }
  };

  const shiftOctave = (layer: LayerConfig | undefined, delta: number) => {
    if (!layer) return;
    const next = Math.max(-24, Math.min(24, layer.transpose + delta * 12));
    updateLayer(layer.id, { transpose: next });
  };

  const handleDrumKitSelect = (kitId: string) => {
    setDrumKitId(kitId);
    sendChannelTone(VR09_DRUM_CHANNEL, kitId);
  };

  const handleDrumVolumeChange = (vol: number) => {
    setDrumVolume(vol);
    sendChannelVolume(VR09_DRUM_CHANNEL, vol);
  };

  const handlePadHit = (padId: string, note: number, velocity: number) => {
    setActivePadId(padId);
    triggerChannelNote(VR09_DRUM_CHANNEL, note, velocity);
    window.setTimeout(() => {
      releaseChannelNote(VR09_DRUM_CHANNEL, note);
      setActivePadId((cur) => (cur === padId ? null : cur));
    }, 90);
  };

  const voiceCeiling = settings.softCeiling ?? 128;
  const voicePct = Math.min(100, Math.round((activeVoiceCount / Math.max(1, voiceCeiling)) * 100));

  return (
    <div className="max-w-[1600px] mx-auto px-3 sm:px-4 py-3 space-y-3">
      {/* Compact Program / Preset Quick Strip */}
      <section
        aria-label="Master Preset Strip"
        className="rounded-xl border border-[var(--vr-border)] bg-[var(--vr-panel)] px-3 py-2 flex items-center gap-2 overflow-x-auto"
      >
        <span className="text-[10px] font-extrabold uppercase tracking-widest text-[var(--vr-amber)] shrink-0 pr-1">
          PROGRAM
        </span>
        {presets.slice(0, 8).map((preset, idx) => {
          const isActive = preset.id === activePresetId;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => recallPreset(preset.id)}
              className={`min-h-[44px] px-3 rounded-lg border text-left transition-all shrink-0 flex items-center gap-2 cursor-pointer ${
                isActive
                  ? 'border-[var(--vr-red)] bg-[var(--vr-red)]/18 text-white shadow-[0_0_12px_rgba(227,38,46,0.28)]'
                  : 'border-[var(--vr-border)] bg-[var(--vr-bg)] text-[var(--vr-muted)] hover:text-white hover:border-zinc-500'
              }`}
            >
              <span className="text-[11px] font-mono font-bold tabular-nums text-[var(--vr-amber)]">
                {idx + 1}
              </span>
              <span className="text-xs font-bold whitespace-nowrap">{preset.name}</span>
            </button>
          );
        })}

        {saveOpen ? (
          <div className="flex items-center gap-1.5 shrink-0 ml-auto">
            <input
              type="text"
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSavePreset();
                if (e.key === 'Escape') setSaveOpen(false);
              }}
              placeholder="Preset name..."
              className="min-h-[44px] w-36 px-2.5 rounded-lg border border-[var(--vr-amber)] bg-[var(--vr-bg)] text-xs text-white focus:outline-none"
              autoFocus
            />
            <button
              type="button"
              onClick={handleSavePreset}
              aria-label="Confirm save preset"
              className="min-h-[44px] min-w-[44px] rounded-lg bg-[var(--vr-red)] text-white flex items-center justify-center cursor-pointer"
            >
              <Check className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setSaveOpen(false)}
              aria-label="Cancel save preset"
              className="min-h-[44px] min-w-[44px] rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)] text-[var(--vr-muted)] flex items-center justify-center cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setSaveOpen(true)}
            className="min-h-[44px] px-3 rounded-lg border border-dashed border-[var(--vr-border)] hover:border-[var(--vr-amber)] bg-[var(--vr-bg)] text-xs font-bold text-[var(--vr-amber)] flex items-center gap-1.5 shrink-0 ml-auto cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Save Preset
          </button>
        )}
      </section>

      {/* NORD / VR-09 4-ZONE MASTER CONSOLE (iPad-exclusive controls; hardware knobs monitored below) */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
        {/* ==================== ZONE 1: ORGAN ==================== */}
        <section
          aria-label="Organ Section"
          className={`rounded-xl border-2 bg-[var(--vr-panel)] flex flex-col overflow-hidden transition-colors ${
            organActive
              ? 'border-[var(--vr-amber)]/70 shadow-[0_0_20px_rgba(245,158,11,0.12)]'
              : 'border-[var(--vr-border)]'
          }`}
        >
          <div className="px-3 py-2.5 bg-[var(--vr-bg)] border-b border-[var(--vr-border)] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                  organActive
                    ? 'bg-[var(--vr-amber)] shadow-[0_0_8px_var(--vr-amber)]'
                    : 'bg-zinc-600'
                }`}
              />
              <div className="min-w-0">
                <h2 className="text-xs font-black uppercase tracking-widest text-[var(--vr-amber)]">
                  ORGAN
                </h2>
                <p className="text-[11px] text-[var(--vr-muted)] truncate">
                  {organLayer ? findToneById(organLayer.toneId)?.name ?? organLayer.name : 'Ch 4 • Tonewheel'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => toggleSectionPower('organ')}
              aria-pressed={organActive}
              className={`min-h-[44px] min-w-[68px] px-3 rounded-lg border font-extrabold text-xs uppercase flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                organActive
                  ? 'border-[var(--vr-red)] bg-[var(--vr-red)] text-white shadow-[0_0_12px_rgba(227,38,46,0.45)]'
                  : 'border-[var(--vr-border)] bg-[var(--vr-panel)] text-[var(--vr-muted)] hover:text-white'
              }`}
            >
              <Power className="h-3.5 w-3.5" aria-hidden="true" />
              {organActive ? 'ON' : 'OFF'}
            </button>
          </div>

          <div className="p-3 flex-1 flex flex-col gap-3">
            {/* Quick Organ Tones */}
            <div className="grid grid-cols-3 gap-1.5">
              {ORGAN_QUICK_TONES.map((t) => {
                const selected = organLayer?.toneId === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => ensureSectionLayer('organ', t.id)}
                    className={`min-h-[44px] px-2 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer ${
                      selected
                        ? 'border-[var(--vr-amber)] bg-[var(--vr-amber)]/15 text-[var(--vr-amber)]'
                        : 'border-[var(--vr-border)] bg-[var(--vr-bg)] text-[var(--vr-muted)] hover:text-white'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>

            {/* Level Fader + iPad-exclusive Organ Routing */}
            <div className="flex items-stretch gap-3 flex-1">
              <div className="flex flex-col items-center">
                <TouchFader
                  label="LEVEL"
                  value={organLayer?.volume ?? 105}
                  min={0}
                  max={127}
                  accent="amber"
                  heightClass="h-44"
                  onChange={(v) => {
                    const target = ensureSectionLayer('organ');
                    if (target) setLayerVolume(target.id, v);
                  }}
                />
              </div>

              <div className="flex-1 flex flex-col justify-between gap-2">
                {/* Octave Shift */}
                <div className="flex items-center justify-between gap-1 rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)] p-1">
                  <button
                    type="button"
                    onClick={() => shiftOctave(organLayer, -1)}
                    className="min-h-[44px] min-w-[44px] rounded bg-[var(--vr-panel)] hover:bg-white/10 text-xs font-bold cursor-pointer"
                  >
                    -OCT
                  </button>
                  <span className="text-[11px] font-mono font-bold tabular-nums text-[var(--vr-amber)]">
                    {formatOctave(organLayer?.transpose ?? 0)}
                  </span>
                  <button
                    type="button"
                    onClick={() => shiftOctave(organLayer, 1)}
                    className="min-h-[44px] min-w-[44px] rounded bg-[var(--vr-panel)] hover:bg-white/10 text-xs font-bold cursor-pointer"
                  >
                    +OCT
                  </button>
                </div>

                {/* Routing Toggles */}
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const target = ensureSectionLayer('organ');
                      if (target) updateLayer(target.id, { passSwell: !target.passSwell });
                    }}
                    className={`min-h-[44px] px-2 rounded-lg border text-[11px] font-extrabold uppercase cursor-pointer ${
                      organLayer?.passSwell ?? true
                        ? 'border-[var(--vr-amber)] bg-[var(--vr-amber)]/20 text-[var(--vr-amber)]'
                        : 'border-[var(--vr-border)] bg-[var(--vr-bg)] text-[var(--vr-muted)]'
                    }`}
                  >
                    SWELL
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const target = ensureSectionLayer('organ');
                      if (target) toggleLayerLatch(target.id);
                    }}
                    className={`min-h-[44px] px-2 rounded-lg border text-[11px] font-extrabold uppercase flex items-center justify-center gap-1 cursor-pointer ${
                      organLayer?.latch
                        ? 'border-[var(--vr-amber)] bg-[var(--vr-amber)]/20 text-[var(--vr-amber)]'
                        : 'border-[var(--vr-border)] bg-[var(--vr-bg)] text-[var(--vr-muted)]'
                    }`}
                  >
                    <Lock className="h-3 w-3" aria-hidden="true" />
                    LATCH
                  </button>
                </div>

                {/* Read-only Drawbar registration summary */}
                <div className="rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)] px-2.5 py-2 text-center select-none">
                  <div className="text-[9px] font-bold uppercase tracking-wider text-[var(--vr-muted)] mb-0.5">
                    HW Drawbars (Monitor)
                  </div>
                  <div className="lcd-readout text-sm font-mono font-bold tracking-widest tabular-nums">
                    {organ.drawbars.join('')}
                  </div>
                </div>

                {organLayer && (
                  <button
                    type="button"
                    onClick={() => onPickToneForLayer(organLayer.id)}
                    className="min-h-[44px] px-2.5 rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)] hover:border-zinc-500 text-xs font-semibold text-[var(--vr-muted)] hover:text-white flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Search className="h-3.5 w-3.5" aria-hidden="true" />
                    Browse Organ
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* ==================== ZONE 2: PIANO ==================== */}
        <section
          aria-label="Piano Section"
          className={`rounded-xl border-2 bg-[var(--vr-panel)] flex flex-col overflow-hidden transition-colors ${
            pianoActive
              ? 'border-zinc-300/70 shadow-[0_0_20px_rgba(244,244,240,0.1)]'
              : 'border-[var(--vr-border)]'
          }`}
        >
          <div className="px-3 py-2.5 bg-[var(--vr-bg)] border-b border-[var(--vr-border)] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                  pianoActive
                    ? 'bg-white shadow-[0_0_8px_rgba(255,255,255,0.85)]'
                    : 'bg-zinc-600'
                }`}
              />
              <div className="min-w-0">
                <h2 className="text-xs font-black uppercase tracking-widest text-zinc-100">
                  PIANO / E.PIANO
                </h2>
                <p className="text-[11px] text-[var(--vr-muted)] truncate">
                  {pianoLayer ? findToneById(pianoLayer.toneId)?.name ?? pianoLayer.name : 'Ch 1 • Acoustic / Electric'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => toggleSectionPower('piano')}
              aria-pressed={pianoActive}
              className={`min-h-[44px] min-w-[68px] px-3 rounded-lg border font-extrabold text-xs uppercase flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                pianoActive
                  ? 'border-[var(--vr-red)] bg-[var(--vr-red)] text-white shadow-[0_0_12px_rgba(227,38,46,0.45)]'
                  : 'border-[var(--vr-border)] bg-[var(--vr-panel)] text-[var(--vr-muted)] hover:text-white'
              }`}
            >
              <Power className="h-3.5 w-3.5" aria-hidden="true" />
              {pianoActive ? 'ON' : 'OFF'}
            </button>
          </div>

          <div className="p-3 flex-1 flex flex-col gap-3">
            {/* Quick Piano / EP Tones */}
            <div className="grid grid-cols-3 gap-1.5">
              {PIANO_QUICK_TONES.map((t) => {
                const selected = pianoLayer?.toneId === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => ensureSectionLayer('piano', t.id)}
                    className={`min-h-[44px] px-2 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer ${
                      selected
                        ? 'border-white bg-white/15 text-white'
                        : 'border-[var(--vr-border)] bg-[var(--vr-bg)] text-[var(--vr-muted)] hover:text-white'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>

            {/* Level Fader + Piano Routing Controls */}
            <div className="flex items-stretch gap-3 flex-1">
              <div className="flex flex-col items-center">
                <TouchFader
                  label="LEVEL"
                  value={pianoLayer?.volume ?? 112}
                  min={0}
                  max={127}
                  accent="emerald"
                  heightClass="h-44"
                  onChange={(v) => {
                    const target = ensureSectionLayer('piano');
                    if (target) setLayerVolume(target.id, v);
                  }}
                />
              </div>

              <div className="flex-1 flex flex-col justify-between gap-2">
                {/* Octave Shift */}
                <div className="flex items-center justify-between gap-1 rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)] p-1">
                  <button
                    type="button"
                    onClick={() => shiftOctave(pianoLayer, -1)}
                    className="min-h-[44px] min-w-[44px] rounded bg-[var(--vr-panel)] hover:bg-white/10 text-xs font-bold cursor-pointer"
                  >
                    -OCT
                  </button>
                  <span className="text-[11px] font-mono font-bold tabular-nums text-zinc-100">
                    {formatOctave(pianoLayer?.transpose ?? 0)}
                  </span>
                  <button
                    type="button"
                    onClick={() => shiftOctave(pianoLayer, 1)}
                    className="min-h-[44px] min-w-[44px] rounded bg-[var(--vr-panel)] hover:bg-white/10 text-xs font-bold cursor-pointer"
                  >
                    +OCT
                  </button>
                </div>

                {/* Piano Switches */}
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const target = ensureSectionLayer('piano');
                      if (target) updateLayer(target.id, { passSustain: !target.passSustain });
                    }}
                    className={`min-h-[44px] px-2 rounded-lg border text-[11px] font-extrabold uppercase cursor-pointer ${
                      pianoLayer?.passSustain ?? true
                        ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-300'
                        : 'border-[var(--vr-border)] bg-[var(--vr-bg)] text-[var(--vr-muted)]'
                    }`}
                  >
                    SUSTAIN
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const target = ensureSectionLayer('piano');
                      if (target) updateLayer(target.id, { passSwell: !target.passSwell });
                    }}
                    className={`min-h-[44px] px-2 rounded-lg border text-[11px] font-extrabold uppercase cursor-pointer ${
                      pianoLayer?.passSwell
                        ? 'border-[var(--vr-amber)] bg-[var(--vr-amber)]/20 text-[var(--vr-amber)]'
                        : 'border-[var(--vr-border)] bg-[var(--vr-bg)] text-[var(--vr-muted)]'
                    }`}
                  >
                    SWELL
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const target = ensureSectionLayer('piano');
                      if (target) {
                        updateLayer(target.id, {
                          priority: target.priority === 'high' ? 'normal' : 'high',
                        });
                      }
                    }}
                    className={`col-span-2 min-h-[44px] px-2 rounded-lg border text-[11px] font-extrabold uppercase flex items-center justify-center gap-1.5 cursor-pointer ${
                      (pianoLayer?.priority ?? 'high') === 'high'
                        ? 'border-sky-400/60 bg-sky-500/15 text-sky-200'
                        : 'border-[var(--vr-border)] bg-[var(--vr-bg)] text-[var(--vr-muted)]'
                    }`}
                  >
                    <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                    PRIORITY: {(pianoLayer?.priority ?? 'high').toUpperCase()}
                  </button>
                </div>

                {pianoLayer && (
                  <button
                    type="button"
                    onClick={() => onPickToneForLayer(pianoLayer.id)}
                    className="min-h-[44px] px-2.5 rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)] hover:border-zinc-500 text-xs font-semibold text-[var(--vr-muted)] hover:text-white flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Search className="h-3.5 w-3.5" aria-hidden="true" />
                    Browse Piano / EP
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* ==================== ZONE 3: SYNTH ==================== */}
        <section
          aria-label="Synth Section"
          className={`rounded-xl border-2 bg-[var(--vr-panel)] flex flex-col overflow-hidden transition-colors ${
            synthActive
              ? 'border-[var(--vr-red)]/75 shadow-[0_0_20px_rgba(227,38,46,0.14)]'
              : 'border-[var(--vr-border)]'
          }`}
        >
          <div className="px-3 py-2.5 bg-[var(--vr-bg)] border-b border-[var(--vr-border)] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                  synthActive
                    ? 'bg-[var(--vr-red)] shadow-[0_0_8px_var(--vr-red)]'
                    : 'bg-zinc-600'
                }`}
              />
              <div className="min-w-0">
                <h2 className="text-xs font-black uppercase tracking-widest text-[var(--vr-red)]">
                  SYNTH / PAD
                </h2>
                <p className="text-[11px] text-[var(--vr-muted)] truncate">
                  {synthLayer ? findToneById(synthLayer.toneId)?.name ?? synthLayer.name : 'Ch 3 • VA Synth & Strings'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => toggleSectionPower('synth')}
              aria-pressed={synthActive}
              className={`min-h-[44px] min-w-[68px] px-3 rounded-lg border font-extrabold text-xs uppercase flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                synthActive
                  ? 'border-[var(--vr-red)] bg-[var(--vr-red)] text-white shadow-[0_0_12px_rgba(227,38,46,0.45)]'
                  : 'border-[var(--vr-border)] bg-[var(--vr-panel)] text-[var(--vr-muted)] hover:text-white'
              }`}
            >
              <Power className="h-3.5 w-3.5" aria-hidden="true" />
              {synthActive ? 'ON' : 'OFF'}
            </button>
          </div>

          <div className="p-3 flex-1 flex flex-col gap-3">
            {/* Quick Synth Tones */}
            <div className="grid grid-cols-3 gap-1.5">
              {SYNTH_QUICK_TONES.map((t) => {
                const selected = synthLayer?.toneId === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => ensureSectionLayer('synth', t.id)}
                    className={`min-h-[44px] px-2 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer ${
                      selected
                        ? 'border-[var(--vr-red)] bg-[var(--vr-red)]/18 text-white'
                        : 'border-[var(--vr-border)] bg-[var(--vr-bg)] text-[var(--vr-muted)] hover:text-white'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>

            {/* Level Fader + Synth Switches */}
            <div className="flex items-stretch gap-3">
              <div className="flex flex-col items-center">
                <TouchFader
                  label="LEVEL"
                  value={synthLayer?.volume ?? 92}
                  min={0}
                  max={127}
                  accent="red"
                  heightClass="h-36"
                  onChange={(v) => {
                    const target = ensureSectionLayer('synth');
                    if (target) setLayerVolume(target.id, v);
                  }}
                />
              </div>

              <div className="flex-1 flex flex-col justify-between gap-2">
                <div className="flex items-center justify-between gap-1 rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)] p-1">
                  <button
                    type="button"
                    onClick={() => shiftOctave(synthLayer, -1)}
                    className="min-h-[40px] min-w-[40px] rounded bg-[var(--vr-panel)] hover:bg-white/10 text-xs font-bold cursor-pointer"
                  >
                    -OCT
                  </button>
                  <span className="text-[11px] font-mono font-bold tabular-nums text-[var(--vr-red)]">
                    {formatOctave(synthLayer?.transpose ?? 0)}
                  </span>
                  <button
                    type="button"
                    onClick={() => shiftOctave(synthLayer, 1)}
                    className="min-h-[40px] min-w-[40px] rounded bg-[var(--vr-panel)] hover:bg-white/10 text-xs font-bold cursor-pointer"
                  >
                    +OCT
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const target = ensureSectionLayer('synth');
                      if (target) toggleLayerLatch(target.id);
                    }}
                    className={`min-h-[44px] px-2 rounded-lg border text-[11px] font-extrabold uppercase flex items-center justify-center gap-1 cursor-pointer ${
                      synthLayer?.latch
                        ? 'border-[var(--vr-amber)] bg-[var(--vr-amber)]/20 text-[var(--vr-amber)]'
                        : 'border-[var(--vr-border)] bg-[var(--vr-bg)] text-[var(--vr-muted)]'
                    }`}
                  >
                    <Lock className="h-3 w-3" aria-hidden="true" />
                    LATCH
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const target = ensureSectionLayer('synth');
                      if (target) updateLayer(target.id, { passSwell: !target.passSwell });
                    }}
                    className={`min-h-[44px] px-2 rounded-lg border text-[11px] font-extrabold uppercase cursor-pointer ${
                      synthLayer?.passSwell
                        ? 'border-[var(--vr-amber)] bg-[var(--vr-amber)]/20 text-[var(--vr-amber)]'
                        : 'border-[var(--vr-border)] bg-[var(--vr-bg)] text-[var(--vr-muted)]'
                    }`}
                  >
                    SWELL
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const target = ensureSectionLayer('synth');
                      if (!target) return;
                      const idx = VOICE_MODE_CYCLE.indexOf(target.voiceMode);
                      const nextMode = VOICE_MODE_CYCLE[(idx + 1) % VOICE_MODE_CYCLE.length];
                      updateLayer(target.id, { voiceMode: nextMode });
                    }}
                    className="col-span-2 min-h-[44px] px-2 rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)] hover:border-zinc-500 text-[11px] font-extrabold uppercase text-[var(--vr-text)] flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Waves className="h-3.5 w-3.5 text-[var(--vr-red)]" aria-hidden="true" />
                    VOICE: {(synthLayer?.voiceMode ?? 'poly').toUpperCase()}
                  </button>
                </div>

                {synthLayer && (
                  <button
                    type="button"
                    onClick={() => onPickToneForLayer(synthLayer.id)}
                    className="min-h-[40px] px-2.5 rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)] hover:border-zinc-500 text-[11px] font-semibold text-[var(--vr-muted)] hover:text-white flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Search className="h-3.5 w-3.5" aria-hidden="true" />
                    Browse Synth / GM2
                  </button>
                )}
              </div>
            </div>

            {/* Hidden VA Synth Filter & Env (Not on VR-09 front panel) */}
            <div className="pt-2 border-t border-[var(--vr-border)] grid grid-cols-2 gap-2 mt-auto">
              <TouchFader
                orientation="horizontal"
                label="CUTOFF"
                value={activeSynthPartial.cutoff}
                min={0}
                max={127}
                accent="red"
                onChange={(v) => setSynthPartialParam('cutoff', v)}
              />
              <TouchFader
                orientation="horizontal"
                label="RESO"
                value={activeSynthPartial.resonance}
                min={0}
                max={127}
                accent="amber"
                onChange={(v) => setSynthPartialParam('resonance', v)}
              />
              <TouchFader
                orientation="horizontal"
                label="ATTACK"
                value={activeSynthPartial.attack}
                min={0}
                max={127}
                accent="emerald"
                onChange={(v) => setSynthPartialParam('attack', v)}
              />
              <TouchFader
                orientation="horizontal"
                label="RELEASE"
                value={activeSynthPartial.release}
                min={0}
                max={127}
                accent="emerald"
                onChange={(v) => setSynthPartialParam('release', v)}
              />
            </div>
          </div>
        </section>

        {/* ==================== ZONE 4: DRUMS / RHYTHM ==================== */}
        <section
          aria-label="Drums Section"
          className={`rounded-xl border-2 bg-[var(--vr-panel)] flex flex-col overflow-hidden transition-colors ${
            drumEnabled
              ? 'border-orange-400/70 shadow-[0_0_20px_rgba(251,146,60,0.12)]'
              : 'border-[var(--vr-border)]'
          }`}
        >
          <div className="px-3 py-2.5 bg-[var(--vr-bg)] border-b border-[var(--vr-border)] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                  drumEnabled
                    ? 'bg-orange-400 shadow-[0_0_8px_rgba(251,146,60,0.85)]'
                    : 'bg-zinc-600'
                }`}
              />
              <div className="min-w-0">
                <h2 className="text-xs font-black uppercase tracking-widest text-orange-400 flex items-center gap-1.5">
                  <Drum className="h-3.5 w-3.5" aria-hidden="true" />
                  DRUMS / RHYTHM
                </h2>
                <p className="text-[11px] text-[var(--vr-muted)] truncate">
                  Ch 11 • {DRUM_KITS.find((k) => k.id === drumKitId)?.name ?? 'Standard Kit'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                const next = !drumEnabled;
                setDrumEnabled(next);
                if (!next) setGroovePlaying(false);
              }}
              aria-pressed={drumEnabled}
              className={`min-h-[44px] min-w-[68px] px-3 rounded-lg border font-extrabold text-xs uppercase flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                drumEnabled
                  ? 'border-[var(--vr-red)] bg-[var(--vr-red)] text-white shadow-[0_0_12px_rgba(227,38,46,0.45)]'
                  : 'border-[var(--vr-border)] bg-[var(--vr-panel)] text-[var(--vr-muted)] hover:text-white'
              }`}
            >
              <Power className="h-3.5 w-3.5" aria-hidden="true" />
              {drumEnabled ? 'ON' : 'OFF'}
            </button>
          </div>

          <div className="p-3 flex-1 flex flex-col gap-3">
            <div className="flex items-stretch gap-3">
              <div className="flex flex-col items-center">
                <TouchFader
                  label="LEVEL"
                  value={drumVolume}
                  min={0}
                  max={127}
                  accent="amber"
                  heightClass="h-36"
                  onChange={handleDrumVolumeChange}
                />
              </div>

              <div className="flex-1 flex flex-col justify-between gap-2 min-w-0">
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--vr-muted)]">
                    VR-09 Drum Kit
                  </span>
                  <select
                    value={drumKitId}
                    onChange={(e) => handleDrumKitSelect(e.target.value)}
                    className="min-h-[44px] px-2.5 rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)] text-xs font-semibold text-white focus:outline-none focus:border-orange-400"
                  >
                    {DRUM_KITS.map((kit) => (
                      <option key={kit.id} value={kit.id}>
                        {kit.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--vr-muted)]">
                    Groove Pattern ({bpm} BPM)
                  </span>
                  <select
                    value={grooveId}
                    onChange={(e) => setGrooveId(e.target.value)}
                    className="min-h-[44px] px-2.5 rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)] text-xs font-semibold text-white focus:outline-none focus:border-orange-400"
                  >
                    {VR09_DRUM_GROOVES.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                </label>

                <button
                  type="button"
                  disabled={!drumEnabled}
                  onClick={() => setGroovePlaying((p) => !p)}
                  className={`min-h-[48px] px-3 rounded-lg border font-extrabold text-xs uppercase flex items-center justify-center gap-2 cursor-pointer transition-all disabled:opacity-40 ${
                    groovePlaying
                      ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300 shadow-[0_0_12px_rgba(52,211,153,0.28)]'
                      : 'border-orange-400/60 bg-orange-500/15 text-orange-200 hover:bg-orange-500/25'
                  }`}
                >
                  {groovePlaying ? (
                    <>
                      <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                      STOP GROOVE
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                      START GROOVE
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* 16-Step LED Chase Bar */}
            <div className="grid grid-cols-16 gap-1" aria-hidden="true">
              {Array.from({ length: 16 }).map((_, i) => {
                const isBeat = i % 4 === 0;
                const active = groovePlaying && grooveStep === i;
                return (
                  <span
                    key={i}
                    className={`h-2 rounded-sm transition-colors ${
                      active
                        ? 'bg-[var(--vr-red)] shadow-[0_0_8px_var(--vr-red)]'
                        : isBeat
                          ? 'bg-zinc-600'
                          : 'bg-zinc-800'
                    }`}
                  />
                );
              })}
            </div>

            {/* 8 Touch Drum Trigger Pads */}
            <div className="grid grid-cols-4 gap-1.5 mt-auto">
              {VR09_DRUM_PADS.map((pad) => {
                const hit = activePadId === pad.id;
                return (
                  <button
                    key={pad.id}
                    type="button"
                    disabled={!drumEnabled}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      handlePadHit(pad.id, pad.note, pad.defaultVelocity);
                    }}
                    className={`touch-none min-h-[52px] rounded-lg border flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer select-none disabled:opacity-40 ${
                      hit
                        ? 'border-white bg-[var(--vr-red)] text-white scale-95'
                        : pad.accent === 'red'
                          ? 'border-[var(--vr-red)]/50 bg-[var(--vr-bg)] hover:border-[var(--vr-red)] text-white'
                          : pad.accent === 'amber'
                            ? 'border-[var(--vr-amber)]/45 bg-[var(--vr-bg)] hover:border-[var(--vr-amber)] text-[var(--vr-amber)]'
                            : 'border-[var(--vr-border)] bg-[var(--vr-bg)] hover:border-zinc-500 text-[var(--vr-text)]'
                    }`}
                  >
                    <span className="text-xs font-black tracking-wide">{pad.shortLabel}</span>
                    <span className="text-[9px] text-[var(--vr-muted)]">{pad.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      </div>

      {/* ==================== EXTRA MULTI-LAYERS MIXER (when >3 layers active) ==================== */}
      {extraLayers.length > 0 && (
        <section
          aria-label="Additional Layers Mixer"
          className="rounded-xl border border-[var(--vr-border)] bg-[var(--vr-panel)] p-3 space-y-2.5"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-extrabold uppercase tracking-widest text-[var(--vr-amber)]">
              EXTRA LAYERS ({extraLayers.length})
            </span>
            <span className="text-[10px] font-mono text-[var(--vr-muted)]">
              Live CC 7 Volume • Mute • Latch
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {extraLayers.map((layer) => {
              const toneName = findToneById(layer.toneId)?.name ?? layer.name;
              const isMuted = layer.muted || !layer.enabled;
              return (
                <div
                  key={layer.id}
                  className={`rounded-lg border p-2.5 bg-[var(--vr-bg)] flex flex-col gap-2 ${
                    isMuted ? 'border-[var(--vr-border)] opacity-60' : 'border-sky-500/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">{layer.name}</div>
                      <div className="text-[10px] font-mono text-[var(--vr-muted)] truncate">
                        Ch {layer.channel} • {toneName}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleLayerMute(layer.id)}
                        aria-label={isMuted ? `Unmute ${layer.name}` : `Mute ${layer.name}`}
                        className={`min-h-[40px] min-w-[40px] rounded-lg border flex items-center justify-center cursor-pointer ${
                          isMuted
                            ? 'border-[var(--vr-red)]/60 bg-[var(--vr-red)]/15 text-[var(--vr-red)]'
                            : 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                        }`}
                      >
                        {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleLayerLatch(layer.id)}
                        aria-label={`Toggle latch for ${layer.name}`}
                        className={`min-h-[40px] min-w-[40px] rounded-lg border flex items-center justify-center cursor-pointer ${
                          layer.latch
                            ? 'border-[var(--vr-amber)] bg-[var(--vr-amber)]/20 text-[var(--vr-amber)]'
                            : 'border-[var(--vr-border)] bg-[var(--vr-panel)] text-[var(--vr-muted)]'
                        }`}
                      >
                        <Lock className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <TouchFader
                    orientation="horizontal"
                    label="VOL"
                    value={layer.volume}
                    min={0}
                    max={127}
                    accent="sky"
                    onChange={(v) => setLayerVolume(layer.id, v)}
                  />
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* ==================== MASTER SWELL + LIVE VOICES ==================== */}
      <section
        aria-label="Master Swell and Voice Meter"
        className="rounded-xl border border-[var(--vr-border)] bg-[var(--vr-panel)] p-3 flex flex-col sm:flex-row sm:items-center gap-3"
      >
        <div className="flex-1">
          <TouchFader
            orientation="horizontal"
            label="MASTER SWELL (CC 11 • SWELL LAYERS ONLY)"
            value={masterSwell}
            min={0}
            max={127}
            accent="amber"
            onChange={setMasterSwell}
          />
        </div>

        <div className="flex items-center gap-4 px-3 py-2 rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)] text-xs font-mono tabular-nums shrink-0">
          <span className="flex items-center gap-1.5 text-[var(--vr-muted)]">
            <Music2 className="h-3.5 w-3.5 text-[var(--vr-amber)]" aria-hidden="true" />
            Voices:
            <strong
              className={
                voicePct >= 90
                  ? 'text-[var(--vr-red)]'
                  : voicePct >= 70
                    ? 'text-[var(--vr-amber)]'
                    : 'text-emerald-400'
              }
            >
              {activeVoiceCount}/{voiceCeiling}
            </strong>
          </span>
          <span className="flex items-center gap-1 text-[var(--vr-muted)]">
            <Zap className="h-3.5 w-3.5 text-[var(--vr-red)]" aria-hidden="true" />
            {layers.filter((l) => l.enabled && !l.muted).length} Layers
          </span>
        </div>
      </section>

      {/* ==================== READ-ONLY VR-09 HARDWARE PANEL MONITOR ==================== */}
      <HardwareMonitorStrip />
    </div>
  );
}
