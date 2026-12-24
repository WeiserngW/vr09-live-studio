import { useState } from 'react';
import {
  Disc3,
  Flame,
  PauseOctagon,
  RefreshCw,
  Sliders,
  Sparkles,
  Waves,
} from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import { DrawbarBank } from './DrawbarBank';
import { TouchFader } from './TouchFader';

type DeepEditTab = 'organ' | 'synth' | 'effects';

const ORGAN_TYPES = ['Jazz', 'Rock', 'Transistor'] as const;
const VIB_CHORUS_MODES = ['OFF', 'V1', 'V2', 'V3', 'C1', 'C2', 'C3'] as const;
const ROTARY_TYPES = ['Type 1', 'Type 2', 'Type 3'] as const;

const SYNTH_WAVES = [
  'Saw',
  'Square',
  'PW-Sqr',
  'Triangle',
  'Sine',
  'Noise',
  'SuperSaw',
] as const;

const OVERDRIVE_TYPES = ['Tube', 'Blues', 'Crunch', 'Heavy'] as const;

const MFX_TYPES = [
  'Stereo Chorus',
  'Flanger',
  'Phaser',
  'Step Phaser',
  'Tremolo',
  'Auto Pan',
  'Rotary',
  'Auto Wah',
  'Ring Mod',
  'Lo-Fi Comp',
  'Bit Crusher',
  'Tape Echo',
  'Stereo Delay',
  'Reverse Delay',
  'Pitch Shifter',
  'Harmonic Enhancer',
  'Slicer',
  'Isolator',
  'Speaker Sim',
  'Ensemble',
] as const;

export function DeepEditView() {
  const organ = useStudioStore((s) => s.organ);
  const setOrganParam = useStudioStore((s) => s.setOrganParam);
  const applyOrganRecipe = useStudioStore((s) => s.applyOrganRecipe);

  const synth = useStudioStore((s) => s.synth);
  const setSynthActivePart = useStudioStore((s) => s.setSynthActivePart);
  const setSynthActivePartial = useStudioStore((s) => s.setSynthActivePartial);
  const setSynthPartialParam = useStudioStore((s) => s.setSynthPartialParam);
  const setSynthLfo = useStudioStore((s) => s.setSynthLfo);

  const effects = useStudioStore((s) => s.effects);
  const setEffectParam = useStudioStore((s) => s.setEffectParam);

  const bpm = useStudioStore((s) => s.bpm);
  const setBpm = useStudioStore((s) => s.setBpm);
  const requestSyncRQ1 = useStudioStore((s) => s.requestSyncRQ1);

  const [activeTab, setActiveTab] = useState<DeepEditTab>('organ');
  const [syncPulse, setSyncPulse] = useState(false);

  const activePartialIndex = synth.activePartial === 'all' ? 0 : synth.activePartial - 1;
  const activePartial = synth.partials[activePartialIndex] ?? synth.partials[0];

  const handleSync = () => {
    requestSyncRQ1();
    setSyncPulse(true);
    window.setTimeout(() => setSyncPulse(false), 500);
  };

  const currentVibIndex = organ.vibChorusOn ? organ.vibChorusType + 1 : 0;

  return (
    <div className="mx-auto max-w-[1440px] p-3 sm:p-4 space-y-4">
      {/* HEADER: Upper/Lower Part Selector, Sync from VR-09 (RQ1), Sub-Tabs */}
      <section className="rounded-xl border border-[var(--vr-border)] bg-[var(--vr-panel)] p-3 flex flex-wrap items-center justify-between gap-3">
        {/* Sub-Tabs */}
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Deep Edit Sections">
          {(
            [
              { id: 'organ', label: 'Organ', icon: Sliders },
              { id: 'synth', label: 'VA Synth (3-Partial)', icon: Waves },
              { id: 'effects', label: 'Effects', icon: Sparkles },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[44px] px-4 rounded-lg border text-xs sm:text-sm font-bold flex items-center gap-2 transition-colors cursor-pointer ${
                  active
                    ? 'border-[var(--vr-red)] bg-[var(--vr-red)]/20 text-white'
                    : 'border-[var(--vr-border)] bg-[var(--vr-bg)] text-[var(--vr-muted)] hover:text-white hover:border-zinc-500'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Upper / Lower Selector + RQ1 Sync */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="flex rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)] overflow-hidden"
            role="group"
            aria-label="Active VR-09 Part"
          >
            {(['upper', 'lower'] as const).map((part) => {
              const selected = synth.activePart === part;
              return (
                <button
                  key={part}
                  type="button"
                  onClick={() => setSynthActivePart(part)}
                  aria-pressed={selected}
                  className={`min-h-[44px] px-4 text-xs font-extrabold uppercase tracking-wider cursor-pointer ${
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

          <button
            type="button"
            onClick={handleSync}
            className={`min-h-[44px] px-3.5 rounded-lg border text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer ${
              syncPulse
                ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                : 'border-[var(--vr-amber)]/50 bg-[var(--vr-amber)]/10 hover:bg-[var(--vr-amber)]/20 text-[var(--vr-amber)]'
            }`}
          >
            <RefreshCw
              className={`h-4 w-4 shrink-0 ${syncPulse ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Sync from VR-09 (RQ1)</span>
          </button>
        </div>
      </section>

      {/* TAB 1: ORGAN */}
      {activeTab === 'organ' && (
        <div className="space-y-4">
          {/* 1-Tap Community Organ Recipes (Headroom + Twin Rotary Polish) */}
          <section className="rounded-xl border border-[var(--vr-amber)]/40 bg-[var(--vr-panel)] p-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[var(--vr-amber)]">
                Community Organ Recipes (1-Tap)
              </h3>
              <p className="text-[11px] text-[var(--vr-muted)]">
                Tames VR-09 preamp harshness (Level 88–92) + Twin Rotary &amp; Leakage balance.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => applyOrganRecipe('pro-polish')}
                className="min-h-[44px] px-3.5 rounded-lg border border-[var(--vr-amber)] bg-[var(--vr-amber)]/15 hover:bg-[var(--vr-amber)]/25 text-[var(--vr-amber)] text-xs font-extrabold cursor-pointer"
              >
                Pro Organ Polish (Lvl 90 + Twin)
              </button>
              <button
                type="button"
                onClick={() => applyOrganRecipe('jimmy-jazz')}
                className="min-h-[44px] px-3.5 rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)] hover:border-zinc-500 text-white text-xs font-bold cursor-pointer"
              >
                Jimmy Jazz B3 (888 + V3)
              </button>
              <button
                type="button"
                onClick={() => applyOrganRecipe('jon-lord')}
                className="min-h-[44px] px-3.5 rounded-lg border border-[var(--vr-red)]/60 bg-[var(--vr-red)]/15 hover:bg-[var(--vr-red)]/25 text-white text-xs font-bold cursor-pointer"
              >
                Jon Lord Rock (OD + Fast Twin)
              </button>
            </div>
          </section>

          {/* Full-Height Drawbar Bank */}
          <DrawbarBank compact={false} showPresets />

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Percussion + Organ Type */}
            <section className="rounded-xl border border-[var(--vr-border)] bg-[var(--vr-panel)] p-3.5 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--vr-muted)]">
                Percussion &amp; Organ Model
              </h3>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setOrganParam('percussionOn', !organ.percussionOn)}
                  aria-pressed={organ.percussionOn}
                  className={`min-h-[48px] rounded-lg border text-xs font-extrabold uppercase tracking-wider cursor-pointer ${
                    organ.percussionOn
                      ? 'border-[var(--vr-red)] bg-[var(--vr-red)]/20 text-white'
                      : 'border-[var(--vr-border)] bg-[var(--vr-bg)] text-[var(--vr-muted)] hover:text-white'
                  }`}
                >
                  Perc: {organ.percussionOn ? 'ON' : 'OFF'}
                </button>

                <button
                  type="button"
                  onClick={() => setOrganParam('percussionSoft', !organ.percussionSoft)}
                  aria-pressed={organ.percussionSoft}
                  className={`min-h-[48px] rounded-lg border text-xs font-extrabold uppercase tracking-wider cursor-pointer ${
                    organ.percussionSoft
                      ? 'border-[var(--vr-amber)] bg-[var(--vr-amber)]/20 text-[var(--vr-amber)]'
                      : 'border-[var(--vr-border)] bg-[var(--vr-bg)] text-[var(--vr-muted)] hover:text-white'
                  }`}
                >
                  {organ.percussionSoft ? 'Soft' : 'Normal'}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setOrganParam('percussionDecay', organ.percussionDecay === 1 ? 0 : 1)
                  }
                  aria-pressed={organ.percussionDecay === 1}
                  className={`min-h-[48px] rounded-lg border text-xs font-extrabold uppercase tracking-wider cursor-pointer ${
                    organ.percussionDecay === 1
                      ? 'border-sky-400 bg-sky-500/20 text-sky-100'
                      : 'border-[var(--vr-border)] bg-[var(--vr-bg)] text-[var(--vr-muted)] hover:text-white'
                  }`}
                >
                  Decay: {organ.percussionDecay === 1 ? 'FAST' : 'SLOW'}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setOrganParam(
                      'percussionHarmonic',
                      organ.percussionHarmonic === 1 ? 0 : 1,
                    )
                  }
                  aria-pressed={organ.percussionHarmonic === 1}
                  className={`min-h-[48px] rounded-lg border text-xs font-extrabold uppercase tracking-wider cursor-pointer ${
                    organ.percussionHarmonic === 1
                      ? 'border-[var(--vr-amber)] bg-[var(--vr-amber)]/20 text-[var(--vr-amber)]'
                      : 'border-[var(--vr-border)] bg-[var(--vr-bg)] text-[var(--vr-text)]'
                  }`}
                >
                  Harmonic: {organ.percussionHarmonic === 1 ? '3RD' : '2ND'}
                </button>
              </div>

              <div className="space-y-1.5 pt-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--vr-muted)]">
                  Organ Type
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {ORGAN_TYPES.map((name, idx) => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => setOrganParam('organType', idx)}
                      aria-pressed={organ.organType === idx}
                      className={`min-h-[44px] rounded-lg border text-xs font-bold cursor-pointer ${
                        organ.organType === idx
                          ? 'border-[var(--vr-red)] bg-[var(--vr-red)]/20 text-white'
                          : 'border-[var(--vr-border)] bg-[var(--vr-bg)] text-[var(--vr-muted)] hover:text-white'
                      }`}
                    >
                      {name}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* Vibrato/Chorus + Key Click & Leakage */}
            <section className="rounded-xl border border-[var(--vr-border)] bg-[var(--vr-panel)] p-3.5 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--vr-muted)]">
                Vibrato / Chorus &amp; Tonewheel
              </h3>

              <div className="grid grid-cols-4 sm:grid-cols-7 lg:grid-cols-4 gap-1.5">
                {VIB_CHORUS_MODES.map((label, idx) => {
                  const selected = currentVibIndex === idx;
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => {
                        if (idx === 0) {
                          setOrganParam('vibChorusOn', false);
                        } else {
                          setOrganParam('vibChorusOn', true);
                          setOrganParam('vibChorusType', idx - 1);
                        }
                      }}
                      aria-pressed={selected}
                      className={`min-h-[44px] rounded-lg border text-xs font-mono font-bold cursor-pointer ${
                        selected
                          ? 'border-[var(--vr-amber)] bg-[var(--vr-amber)]/20 text-[var(--vr-amber)]'
                          : 'border-[var(--vr-border)] bg-[var(--vr-bg)] text-[var(--vr-muted)] hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-3 pt-1">
                <TouchFader
                  orientation="horizontal"
                  label="Key Click"
                  value={organ.keyClick}
                  min={0}
                  max={15}
                  accent="amber"
                  onChange={(v) => setOrganParam('keyClick', v)}
                />
                <TouchFader
                  orientation="horizontal"
                  label="Leakage"
                  value={organ.leakage}
                  min={0}
                  max={15}
                  accent="sky"
                  onChange={(v) => setOrganParam('leakage', v)}
                />
              </div>
            </section>

            {/* Rotary Speaker & Drive */}
            <section className="rounded-xl border border-[var(--vr-border)] bg-[var(--vr-panel)] p-3.5 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--vr-muted)]">
                Rotary Speaker &amp; Drive
              </h3>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setOrganParam('rotarySpeed', organ.rotarySpeed === 1 ? 0 : 1)}
                  aria-pressed={organ.rotarySpeed === 1}
                  className={`min-h-[52px] rounded-lg border text-xs font-extrabold uppercase flex items-center justify-center gap-2 cursor-pointer ${
                    organ.rotarySpeed === 1
                      ? 'border-[var(--vr-red)] bg-[var(--vr-red)]/20 text-white'
                      : 'border-[var(--vr-border)] bg-[var(--vr-bg)] text-[var(--vr-text)]'
                  }`}
                >
                  <Disc3
                    className={`h-4 w-4 ${organ.rotarySpeed === 1 ? 'text-[var(--vr-red)] animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{organ.rotarySpeed === 1 ? 'FAST' : 'SLOW'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setOrganParam('rotaryBrake', !organ.rotaryBrake)}
                  aria-pressed={organ.rotaryBrake}
                  className={`min-h-[52px] rounded-lg border text-xs font-extrabold uppercase flex items-center justify-center gap-2 cursor-pointer ${
                    organ.rotaryBrake
                      ? 'border-[var(--vr-amber)] bg-[var(--vr-amber)]/20 text-[var(--vr-amber)]'
                      : 'border-[var(--vr-border)] bg-[var(--vr-bg)] text-[var(--vr-muted)] hover:text-white'
                  }`}
                >
                  <PauseOctagon className="h-4 w-4" aria-hidden="true" />
                  <span>{organ.rotaryBrake ? 'BRAKE ON' : 'BRAKE'}</span>
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {ROTARY_TYPES.map((label, idx) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => setOrganParam('rotaryType', idx)}
                    aria-pressed={organ.rotaryType === idx}
                    className={`min-h-[44px] rounded-lg border text-xs font-bold cursor-pointer ${
                      organ.rotaryType === idx
                        ? 'border-sky-400 bg-sky-500/20 text-sky-100'
                        : 'border-[var(--vr-border)] bg-[var(--vr-bg)] text-[var(--vr-muted)] hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <TouchFader
                orientation="horizontal"
                label="Rotary Drive (Overdrive)"
                value={effects.overdriveLevel}
                min={0}
                max={127}
                accent="red"
                onChange={(v) => setEffectParam('overdriveLevel', v)}
              />
            </section>
          </div>
        </div>
      )}

      {/* TAB 2: VA SYNTH (3-PARTIAL) */}
      {activeTab === 'synth' && (
        <div className="space-y-4">
          {/* Partial Selector + Switch + Wave Selector */}
          <section className="rounded-xl border border-[var(--vr-border)] bg-[var(--vr-panel)] p-3.5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Synth Partial Selector">
                <span className="text-xs font-bold uppercase tracking-wider text-[var(--vr-muted)] mr-1">
                  Partial:
                </span>
                {([1, 2, 3, 'all'] as const).map((p) => {
                  const selected = synth.activePartial === p;
                  return (
                    <button
                      key={String(p)}
                      type="button"
                      onClick={() => setSynthActivePartial(p)}
                      aria-pressed={selected}
                      className={`min-h-[44px] min-w-[56px] px-3 rounded-lg border text-xs font-extrabold uppercase cursor-pointer ${
                        selected
                          ? 'border-[var(--vr-red)] bg-[var(--vr-red)]/20 text-white'
                          : 'border-[var(--vr-border)] bg-[var(--vr-bg)] text-[var(--vr-muted)] hover:text-white'
                      }`}
                    >
                      {p === 'all' ? 'All' : `P${p}`}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setSynthPartialParam('partialSwitch', !activePartial.partialSwitch)}
                aria-pressed={activePartial.partialSwitch}
                className={`min-h-[44px] px-4 rounded-lg border text-xs font-extrabold uppercase tracking-wider cursor-pointer ${
                  activePartial.partialSwitch
                    ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-200'
                    : 'border-[var(--vr-border)] bg-[var(--vr-bg)] text-[var(--vr-muted)]'
                }`}
              >
                Partial {activePartial.partialSwitch ? 'ENABLED' : 'MUTED'}
              </button>
            </div>

            {/* Oscillator Wave Selector */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--vr-muted)]">
                Oscillator Waveform
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                {SYNTH_WAVES.map((waveName, idx) => {
                  const selected = activePartial.wave === idx;
                  return (
                    <button
                      key={waveName}
                      type="button"
                      onClick={() => setSynthPartialParam('wave', idx)}
                      aria-pressed={selected}
                      className={`min-h-[44px] px-2.5 rounded-lg border text-xs font-bold cursor-pointer ${
                        selected
                          ? 'border-[var(--vr-amber)] bg-[var(--vr-amber)]/20 text-[var(--vr-amber)]'
                          : 'border-[var(--vr-border)] bg-[var(--vr-bg)] text-[var(--vr-muted)] hover:text-white'
                      }`}
                    >
                      {waveName}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Filter, Amp Envelope, LFO */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Filter */}
            <section className="rounded-xl border border-[var(--vr-border)] bg-[var(--vr-panel)] p-3.5 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--vr-muted)]">
                Filter
              </h3>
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
                label="Env Depth"
                value={activePartial.filterEnvDepth}
                min={0}
                max={127}
                accent="sky"
                formatValue={(v) => `${v - 64 > 0 ? '+' : ''}${v - 64}`}
                onChange={(v) => setSynthPartialParam('filterEnvDepth', v)}
              />
            </section>

            {/* Amp Envelope */}
            <section className="rounded-xl border border-[var(--vr-border)] bg-[var(--vr-panel)] p-3.5 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--vr-muted)]">
                Amp Envelope
              </h3>
              <div className="grid grid-cols-2 gap-3">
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
                  label="Decay"
                  value={activePartial.decay}
                  min={0}
                  max={127}
                  accent="amber"
                  onChange={(v) => setSynthPartialParam('decay', v)}
                />
                <TouchFader
                  orientation="horizontal"
                  label="Sustain"
                  value={activePartial.sustain}
                  min={0}
                  max={127}
                  accent="emerald"
                  onChange={(v) => setSynthPartialParam('sustain', v)}
                />
                <TouchFader
                  orientation="horizontal"
                  label="Release"
                  value={activePartial.release}
                  min={0}
                  max={127}
                  accent="red"
                  onChange={(v) => setSynthPartialParam('release', v)}
                />
              </div>
              <TouchFader
                orientation="horizontal"
                label="Partial Level"
                value={activePartial.level}
                min={0}
                max={127}
                accent="emerald"
                onChange={(v) => setSynthPartialParam('level', v)}
              />
            </section>

            {/* LFO */}
            <section className="rounded-xl border border-[var(--vr-border)] bg-[var(--vr-panel)] p-3.5 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--vr-muted)]">
                LFO Modulation
              </h3>
              <TouchFader
                orientation="horizontal"
                label="LFO Rate"
                value={synth.lfoRate}
                min={0}
                max={127}
                accent="amber"
                onChange={(v) => setSynthLfo({ lfoRate: v })}
              />
              <TouchFader
                orientation="horizontal"
                label="Mod Depth"
                value={synth.lfoDepth}
                min={0}
                max={127}
                accent="red"
                onChange={(v) => setSynthLfo({ lfoDepth: v })}
              />
            </section>
          </div>
        </div>
      )}

      {/* TAB 3: EFFECTS */}
      {activeTab === 'effects' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Overdrive, Tone & Compressor */}
          <section className="rounded-xl border border-[var(--vr-border)] bg-[var(--vr-panel)] p-3.5 space-y-3">
            <div className="flex items-center gap-2">
              <Flame className="h-4 w-4 text-[var(--vr-red)]" aria-hidden="true" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--vr-muted)]">
                Overdrive, Tone &amp; Comp
              </h3>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {OVERDRIVE_TYPES.map((name, idx) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => setEffectParam('overdriveType', idx)}
                  aria-pressed={effects.overdriveType === idx}
                  className={`min-h-[44px] rounded-lg border text-xs font-bold cursor-pointer ${
                    effects.overdriveType === idx
                      ? 'border-[var(--vr-red)] bg-[var(--vr-red)]/20 text-white'
                      : 'border-[var(--vr-border)] bg-[var(--vr-bg)] text-[var(--vr-muted)] hover:text-white'
                  }`}
                >
                  {name}
                </button>
              ))}
            </div>

            <TouchFader
              orientation="horizontal"
              label="Overdrive"
              value={effects.overdriveLevel}
              min={0}
              max={127}
              accent="red"
              onChange={(v) => setEffectParam('overdriveLevel', v)}
            />
            <TouchFader
              orientation="horizontal"
              label="Tone"
              value={effects.tone}
              min={0}
              max={127}
              accent="amber"
              formatValue={(v) => `${v - 64 > 0 ? '+' : ''}${v - 64}`}
              onChange={(v) => setEffectParam('tone', v)}
            />
            <TouchFader
              orientation="horizontal"
              label="Compressor"
              value={effects.compressor}
              min={0}
              max={127}
              accent="emerald"
              onChange={(v) => setEffectParam('compressor', v)}
            />
          </section>

          {/* MFX */}
          <section className="rounded-xl border border-[var(--vr-border)] bg-[var(--vr-panel)] p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--vr-muted)]">
                Multi-Effects (MFX)
              </h3>
              <button
                type="button"
                onClick={() => setEffectParam('mfxSwitch', !effects.mfxSwitch)}
                aria-pressed={effects.mfxSwitch}
                className={`min-h-[44px] px-3.5 rounded-lg border text-xs font-extrabold uppercase cursor-pointer ${
                  effects.mfxSwitch
                    ? 'border-sky-400 bg-sky-500/20 text-sky-100'
                    : 'border-[var(--vr-border)] bg-[var(--vr-bg)] text-[var(--vr-muted)]'
                }`}
              >
                MFX {effects.mfxSwitch ? 'ON' : 'OFF'}
              </button>
            </div>

            <label className="block space-y-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--vr-muted)]">
                MFX Type
              </span>
              <select
                value={effects.mfxType}
                onChange={(e) => setEffectParam('mfxType', Number(e.target.value))}
                className="w-full min-h-[44px] rounded-lg border border-[var(--vr-border)] bg-[var(--vr-bg)] px-3 text-sm text-[var(--vr-text)]"
              >
                {MFX_TYPES.map((name, idx) => (
                  <option key={name} value={idx}>
                    {String(idx + 1).padStart(2, '0')} — {name}
                  </option>
                ))}
              </select>
            </label>

            <TouchFader
              orientation="horizontal"
              label="MFX Depth"
              value={effects.mfxDepth}
              min={0}
              max={127}
              accent="sky"
              disabled={!effects.mfxSwitch}
              onChange={(v) => setEffectParam('mfxDepth', v)}
            />
          </section>

          {/* Delay & Reverb */}
          <section className="rounded-xl border border-[var(--vr-border)] bg-[var(--vr-panel)] p-3.5 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--vr-muted)]">
              Delay &amp; Reverb
            </h3>
            <TouchFader
              orientation="horizontal"
              label="Delay Level"
              value={effects.delayLevel}
              min={0}
              max={127}
              accent="amber"
              onChange={(v) => setEffectParam('delayLevel', v)}
            />
            <TouchFader
              orientation="horizontal"
              label="Delay Time (Tempo BPM)"
              value={bpm}
              min={40}
              max={240}
              accent="sky"
              formatValue={(v) => `${v} BPM (${Math.round(60000 / v)}ms)`}
              onChange={(v) => setBpm(v)}
            />
            <TouchFader
              orientation="horizontal"
              label="Reverb Level"
              value={effects.reverbLevel}
              min={0}
              max={127}
              accent="emerald"
              onChange={(v) => setEffectParam('reverbLevel', v)}
            />
          </section>
        </div>
      )}
    </div>
  );
}
