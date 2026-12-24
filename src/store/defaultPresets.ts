import type { LayerConfig, ToneDefinition } from '../midi/types';
import { DEFAULT_DEVICE_ID } from '../midi/rolandSysex';
import {
  DEFAULT_PRIMARY_INPUT_CHANNEL,
  DEFAULT_SOFT_CEILING,
  type ExpressionCurve,
} from '../midi/multiLayerRouter';

export type PresetType = 'registration' | 'multilayer';

export type DrawbarTuple = [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

export interface OrganState {
  drawbars: DrawbarTuple;
  percussionOn: boolean;
  /** 0 = 2nd, 1 = 3rd */
  percussionHarmonic: 0 | 1;
  /** 0 = Slow, 1 = Fast */
  percussionDecay: 0 | 1;
  percussionSoft: boolean;
  vibChorusOn: boolean;
  /** 0..5 (V1, V2, V3, C1, C2, C3) */
  vibChorusType: number;
  /** 0..15 */
  keyClick: number;
  /** 0..15 */
  leakage: number;
  /** 0 = Jazz, 1 = Rock, 2 = Transistor */
  organType: number;
  /** 0 = Slow, 1 = Fast */
  rotarySpeed: 0 | 1;
  rotaryBrake: boolean;
  /** 0..2 */
  rotaryType: number;
}

export interface SynthPartialState {
  partialSwitch: boolean;
  wave: number;
  waveVariation: number;
  pitchCoarse: number;
  pitchFine: number;
  cutoff: number;
  resonance: number;
  filterEnvDepth: number;
  attack: number;
  decay: number;
  sustain: number;
  release: number;
  level: number;
}

export interface SynthState {
  activePart: 'upper' | 'lower';
  activePartial: 1 | 2 | 3 | 'all';
  partials: [SynthPartialState, SynthPartialState, SynthPartialState];
  lfoRate: number;
  lfoDepth: number;
}

export interface EffectsState {
  overdriveLevel: number;
  overdriveType: number;
  tone: number;
  compressor: number;
  mfxSwitch: boolean;
  mfxType: number;
  mfxDepth: number;
  delayLevel: number;
  reverbLevel: number;
}

export interface StudioPreset {
  id: string;
  name: string;
  type: PresetType;
  category?: string;
  color?: string;
  notes?: string;
  /** VR-09 Registration Bank (1–25) */
  registrationBank?: number;
  /** VR-09 Registration Slot (1–4) */
  registrationSlot?: number;
  /** Multi-layer routing stack when type === 'multilayer' */
  layers?: LayerConfig[];
  /** Optional saved 9 drawbar levels (0–8) */
  drawbars?: number[];
  /** Optional saved quick FX overrides */
  effects?: Partial<EffectsState>;
  /** Optional song/preset BPM */
  bpm?: number;
}

export interface SetlistItem {
  id: string;
  title: string;
  presetId: string;
  key?: string;
  bpm?: number;
  notes?: string;
}

export interface StudioSettings {
  /** 1-indexed MIDI channel for VR-09 Registration recall & Local Control (default: 16) */
  controlChannel: number;
  /** 1-indexed primary input channel for MultiLayerRouter (default: 4) */
  primaryInputChannel: number;
  /** Roland SysEx Device ID (default: 0x10 / 16) */
  deviceId: number;
  /** Automatically send CC 122 Local Control ON/OFF when switching preset modes */
  autoLocalControl: boolean;
  /** Soft polyphony ceiling (default: 84, null disables polyphony guard) */
  softCeiling: number | null;
  /** Allow selecting any tone regardless of VR-09 MIDI In Mode 2 channel engine */
  unlockAllTones: boolean;
  /** High-contrast stage theme toggle */
  stageContrast: boolean;
  /** Settle delay in ms after sending an optional base Registration (default: 80) */
  registrationSettleMs: number;
  /** Keep Global Transpose locked across preset/setlist switches (default: true) */
  transposeLocked: boolean;
  /** Expression Pedal (CC 11) response curve remapper */
  expressionCurve: ExpressionCurve;
  /** Minimum output CC 11 floor (0–127) */
  expressionMin: number;
  /** Maximum output CC 11 ceiling (0–127) */
  expressionMax: number;
}

export interface StudioBackupV1 {
  version: 1;
  exportedAt: string;
  presets: StudioPreset[];
  setlist: SetlistItem[];
  favoriteToneIds: string[];
  customTones?: ToneDefinition[];
  settings: StudioSettings;
}

export const DEFAULT_SETTINGS: StudioSettings = {
  controlChannel: 16,
  primaryInputChannel: DEFAULT_PRIMARY_INPUT_CHANNEL,
  deviceId: DEFAULT_DEVICE_ID,
  autoLocalControl: true,
  softCeiling: DEFAULT_SOFT_CEILING,
  unlockAllTones: false,
  stageContrast: false,
  registrationSettleMs: 80,
  transposeLocked: true,
  expressionCurve: 'vr09-fix',
  expressionMin: 0,
  expressionMax: 127,
};

export const DEFAULT_ORGAN_STATE: OrganState = {
  drawbars: [8, 8, 8, 0, 0, 0, 0, 0, 0],
  percussionOn: false,
  percussionHarmonic: 0,
  percussionDecay: 1,
  percussionSoft: false,
  vibChorusOn: false,
  vibChorusType: 5,
  keyClick: 6,
  leakage: 4,
  organType: 0,
  rotarySpeed: 0,
  rotaryBrake: false,
  rotaryType: 0,
};

export function createDefaultPartialState(enabled: boolean): SynthPartialState {
  return {
    partialSwitch: enabled,
    wave: 0,
    waveVariation: 0,
    pitchCoarse: 64,
    pitchFine: 64,
    cutoff: 100,
    resonance: 20,
    filterEnvDepth: 64,
    attack: 8,
    decay: 64,
    sustain: 100,
    release: 32,
    level: 100,
  };
}

export const DEFAULT_SYNTH_STATE: SynthState = {
  activePart: 'upper',
  activePartial: 1,
  partials: [
    createDefaultPartialState(true),
    createDefaultPartialState(false),
    createDefaultPartialState(false),
  ],
  lfoRate: 48,
  lfoDepth: 0,
};

export const DEFAULT_EFFECTS_STATE: EffectsState = {
  overdriveLevel: 0,
  overdriveType: 0,
  tone: 64,
  compressor: 0,
  mfxSwitch: false,
  mfxType: 0,
  mfxDepth: 40,
  delayLevel: 0,
  reverbLevel: 24,
};

export const DRAWBAR_PRESETS: ReadonlyArray<{ name: string; values: DrawbarTuple }> = [
  { name: '888 Jazz', values: [8, 8, 8, 0, 0, 0, 0, 0, 0] },
  { name: 'Full B3', values: [8, 8, 8, 8, 8, 8, 8, 8, 8] },
  { name: 'Gospel Shout', values: [8, 0, 8, 0, 0, 0, 0, 0, 8] },
  { name: 'Rock Grit', values: [8, 8, 8, 6, 4, 2, 0, 0, 0] },
  { name: 'Squabble', values: [8, 0, 0, 0, 0, 0, 0, 8, 8] },
  { name: 'Soft Flute', values: [0, 0, 8, 4, 0, 0, 0, 0, 0] },
];

export const DEFAULT_PRESETS: StudioPreset[] = [
  {
    id: 'preset-worship-piano-pad-strings',
    name: 'Worship Piano + Pad + Strings',
    type: 'multilayer',
    category: 'Worship',
    color: '#38bdf8',
    bpm: 72,
    notes: 'Grand Piano (High priority) with Swell-controlled Warm Pad & Lush Strings.',
    layers: [
      {
        id: 'layer-worship-piano',
        name: 'Concert Grand',
        enabled: true,
        muted: false,
        channel: 4,
        toneId: 'vr09-piano-concert',
        volume: 118,
        pan: 64,
        lowNote: 21,
        highNote: 108,
        transpose: 0,
        velMin: 1,
        velMax: 127,
        voiceMode: 'poly',
        voiceCap: 16,
        priority: 'high',
        latch: false,
        passSustain: true,
        passSwell: false,
        passPitchBend: false,
        passMod: false,
      },
      {
        id: 'layer-worship-pad',
        name: 'Warm Analog Pad',
        enabled: true,
        muted: false,
        channel: 3,
        toneId: 'vr09-pad-warm',
        volume: 86,
        pan: 56,
        lowNote: 36,
        highNote: 96,
        transpose: 0,
        velMin: 1,
        velMax: 127,
        voiceMode: 'poly',
        voiceCap: 8,
        priority: 'background',
        latch: false,
        passSustain: true,
        passSwell: true,
        passPitchBend: false,
        passMod: true,
      },
      {
        id: 'layer-worship-strings',
        name: 'Slow Lush Strings',
        enabled: true,
        muted: false,
        channel: 1,
        toneId: 'vr09-str-slow',
        volume: 74,
        pan: 72,
        lowNote: 48,
        highNote: 108,
        transpose: 0,
        velMin: 1,
        velMax: 127,
        voiceMode: 'poly',
        voiceCap: 8,
        priority: 'background',
        latch: false,
        passSustain: true,
        passSwell: true,
        passPitchBend: false,
        passMod: false,
      },
    ],
    effects: {
      reverbLevel: 54,
      delayLevel: 22,
      overdriveLevel: 0,
    },
  },
  {
    id: 'preset-funk-split-bass-ep-brass',
    name: 'Funk Split: Bass + EP + Brass',
    type: 'multilayer',
    category: 'Funk / Soul',
    color: '#f59e0b',
    bpm: 108,
    notes: 'LH Lowest-Note Slap Bass (C1–B3), RH Suitcase EP + Clav + Velocity-Gated Brass Stabs.',
    layers: [
      {
        id: 'layer-funk-bass',
        name: 'Slap Bass (LH)',
        enabled: true,
        muted: false,
        channel: 2,
        toneId: 'vr09-bass-slap',
        volume: 112,
        pan: 64,
        lowNote: 24,
        highNote: 59,
        transpose: 0,
        velMin: 1,
        velMax: 127,
        voiceMode: 'lowest',
        voiceCap: 1,
        priority: 'high',
        latch: false,
        passSustain: false,
        passSwell: false,
        passPitchBend: true,
        passMod: false,
      },
      {
        id: 'layer-funk-ep',
        name: '70s Suitcase EP',
        enabled: true,
        muted: false,
        channel: 4,
        toneId: 'vr09-ep-70s-suitcase',
        volume: 110,
        pan: 58,
        lowNote: 60,
        highNote: 108,
        transpose: 0,
        velMin: 1,
        velMax: 127,
        voiceMode: 'poly',
        voiceCap: 12,
        priority: 'high',
        latch: false,
        passSustain: true,
        passSwell: false,
        passPitchBend: true,
        passMod: true,
      },
      {
        id: 'layer-funk-clav',
        name: 'Clavinet D6',
        enabled: true,
        muted: false,
        channel: 3,
        toneId: 'vr09-ep-clav-d6',
        volume: 82,
        pan: 74,
        lowNote: 60,
        highNote: 96,
        transpose: 0,
        velMin: 1,
        velMax: 127,
        voiceMode: 'poly',
        voiceCap: 8,
        priority: 'normal',
        latch: false,
        passSustain: false,
        passSwell: false,
        passPitchBend: false,
        passMod: false,
      },
      {
        id: 'layer-funk-brass',
        name: 'Brass Stabs (Vel >100)',
        enabled: true,
        muted: false,
        channel: 1,
        toneId: 'vr09-brass-full',
        volume: 108,
        pan: 64,
        lowNote: 60,
        highNote: 96,
        transpose: 0,
        velMin: 100,
        velMax: 127,
        voiceMode: 'poly',
        voiceCap: 6,
        priority: 'normal',
        latch: false,
        passSustain: false,
        passSwell: true,
        passPitchBend: true,
        passMod: false,
      },
    ],
    effects: {
      reverbLevel: 26,
      delayLevel: 0,
      overdriveLevel: 14,
    },
  },
  {
    id: 'preset-ambient-pad-bell-ep',
    name: 'Ambient Pad + Bell + EP',
    type: 'multilayer',
    category: 'Ambient',
    color: '#a855f7',
    bpm: 80,
    notes: 'Glass Shimmer Pad, Dyno Bell EP, and 4-voice capped Deep Atmos drone layer.',
    layers: [
      {
        id: 'layer-amb-glass',
        name: 'Glass Shimmer Pad',
        enabled: true,
        muted: false,
        channel: 4,
        toneId: 'vr09-pad-glass',
        volume: 96,
        pan: 52,
        lowNote: 36,
        highNote: 108,
        transpose: 0,
        velMin: 1,
        velMax: 127,
        voiceMode: 'poly',
        voiceCap: 8,
        priority: 'normal',
        latch: false,
        passSustain: true,
        passSwell: true,
        passPitchBend: false,
        passMod: true,
      },
      {
        id: 'layer-amb-ep',
        name: 'Dyno Bell EP',
        enabled: true,
        muted: false,
        channel: 3,
        toneId: 'vr09-ep-dyno',
        volume: 104,
        pan: 72,
        lowNote: 48,
        highNote: 108,
        transpose: 0,
        velMin: 1,
        velMax: 127,
        voiceMode: 'poly',
        voiceCap: 10,
        priority: 'high',
        latch: false,
        passSustain: true,
        passSwell: false,
        passPitchBend: false,
        passMod: false,
      },
      {
        id: 'layer-amb-atmos',
        name: 'Deep Atmos Pad',
        enabled: true,
        muted: false,
        channel: 1,
        toneId: 'vr09-pad-atmos',
        volume: 84,
        pan: 64,
        lowNote: 24,
        highNote: 72,
        transpose: 0,
        velMin: 1,
        velMax: 127,
        voiceMode: 'cap',
        voiceCap: 4,
        priority: 'background',
        latch: false,
        passSustain: true,
        passSwell: true,
        passPitchBend: false,
        passMod: true,
      },
    ],
    effects: {
      reverbLevel: 76,
      delayLevel: 48,
      overdriveLevel: 0,
    },
  },
  {
    id: 'preset-power-rock-organ-synth-sub',
    name: 'Power Rock: Organ + Lead + Sub',
    type: 'multilayer',
    category: 'Rock',
    color: '#ef4444',
    bpm: 128,
    registrationBank: 1,
    registrationSlot: 2,
    notes: 'Loads Reg 1-2 base, then layers Rock B3 Organ, Highest-Note Saw Lead, and LH Sub Bass.',
    layers: [
      {
        id: 'layer-rock-organ',
        name: 'Rock B3 Organ',
        enabled: true,
        muted: false,
        channel: 4,
        toneId: 'vr09-organ-rock',
        volume: 116,
        pan: 64,
        lowNote: 36,
        highNote: 108,
        transpose: 0,
        velMin: 1,
        velMax: 127,
        voiceMode: 'poly',
        voiceCap: 12,
        priority: 'high',
        latch: false,
        passSustain: false,
        passSwell: true,
        passPitchBend: true,
        passMod: true,
      },
      {
        id: 'layer-rock-lead',
        name: 'Saw Lead (Top Note)',
        enabled: true,
        muted: false,
        channel: 3,
        toneId: 'vr09-lead-saw',
        volume: 94,
        pan: 72,
        lowNote: 60,
        highNote: 108,
        transpose: 0,
        velMin: 1,
        velMax: 127,
        voiceMode: 'highest',
        voiceCap: 1,
        priority: 'normal',
        latch: false,
        passSustain: false,
        passSwell: false,
        passPitchBend: true,
        passMod: true,
      },
      {
        id: 'layer-rock-sub',
        name: 'Synth Sub Bass (LH)',
        enabled: true,
        muted: false,
        channel: 2,
        toneId: 'vr09-bass-synth-sub',
        volume: 106,
        pan: 64,
        lowNote: 24,
        highNote: 59,
        transpose: 0,
        velMin: 1,
        velMax: 127,
        voiceMode: 'lowest',
        voiceCap: 1,
        priority: 'high',
        latch: false,
        passSustain: false,
        passSwell: false,
        passPitchBend: false,
        passMod: false,
      },
    ],
    drawbars: [8, 8, 8, 6, 4, 2, 0, 0, 0],
    effects: {
      overdriveLevel: 48,
      reverbLevel: 28,
      delayLevel: 12,
    },
  },
  {
    id: 'preset-reg-1-1',
    name: 'Reg 1-1: Concert Grand',
    type: 'registration',
    category: 'Registration',
    color: '#10b981',
    registrationBank: 1,
    registrationSlot: 1,
    notes: 'Native VR-09 Registration Bank 1 Slot 1 (Local Control ON).',
  },
  {
    id: 'preset-reg-1-2',
    name: 'Reg 1-2: B3 Rock Organ',
    type: 'registration',
    category: 'Registration',
    color: '#10b981',
    registrationBank: 1,
    registrationSlot: 2,
    notes: 'Native VR-09 Registration Bank 1 Slot 2 (Local Control ON).',
  },
  {
    id: 'preset-reg-1-3',
    name: 'Reg 1-3: Rhodes Warm',
    type: 'registration',
    category: 'Registration',
    color: '#10b981',
    registrationBank: 1,
    registrationSlot: 3,
    notes: 'Native VR-09 Registration Bank 1 Slot 3 (Local Control ON).',
  },
  {
    id: 'preset-reg-1-4',
    name: 'Reg 1-4: Analog Brass',
    type: 'registration',
    category: 'Registration',
    color: '#10b981',
    registrationBank: 1,
    registrationSlot: 4,
    notes: 'Native VR-09 Registration Bank 1 Slot 4 (Local Control ON).',
  },
];

export const DEFAULT_SETLIST: SetlistItem[] = [
  {
    id: 'set-1',
    title: 'Opening Ballad (Piano + Pad)',
    presetId: 'preset-worship-piano-pad-strings',
    key: 'G',
    bpm: 72,
    notes: 'Bring Swell up on Chorus 2.',
  },
  {
    id: 'set-2',
    title: 'Uptempo Funk Groove',
    presetId: 'preset-funk-split-bass-ep-brass',
    key: 'Em',
    bpm: 108,
    notes: 'Hit RH hard (>100 vel) for brass stabs.',
  },
  {
    id: 'set-3',
    title: 'Atmospheric Interlude',
    presetId: 'preset-ambient-pad-bell-ep',
    key: 'D',
    bpm: 80,
    notes: 'Latch Atmos pad for seamless transition.',
  },
  {
    id: 'set-4',
    title: 'Rock Finale (Native B3 Reg)',
    presetId: 'preset-reg-1-2',
    key: 'A',
    bpm: 128,
    notes: 'Direct VR-09 Registration 1-2 with Local Control ON.',
  },
];
