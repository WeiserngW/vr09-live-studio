export type VoiceMode = 'poly' | 'cap' | 'mono' | 'lowest' | 'highest';

export type LayerPriority = 'high' | 'normal' | 'background';

export interface LayerConfig {
  id: string;
  name: string;
  enabled: boolean;
  muted: boolean;
  /** 1-indexed MIDI channel (1–16) */
  channel: number;
  toneId: string;
  /** CC 7 volume (0–127) */
  volume: number;
  /** CC 10 pan (0–127, center 64) */
  pan: number;
  /** Lowest MIDI note inclusive (0–127) */
  lowNote: number;
  /** Highest MIDI note inclusive (0–127) */
  highNote: number;
  /** Semitone transpose (-24..24) */
  transpose: number;
  /** Minimum input velocity (1–127) */
  velMin: number;
  /** Maximum input velocity (1–127) */
  velMax: number;
  voiceMode: VoiceMode;
  /** Max simultaneous voices when voiceMode === 'cap' */
  voiceCap: number;
  priority: LayerPriority;
  latch: boolean;
  passSustain: boolean;
  passSwell: boolean;
  passPitchBend: boolean;
  passMod: boolean;
}

export type ToneCategory =
  | 'Organ'
  | 'Piano'
  | 'E.Piano'
  | 'Synth Lead'
  | 'Synth Pad'
  | 'Strings'
  | 'Brass'
  | 'Bass'
  | 'Drum'
  | 'GM2';

export type ToneEngine = 'panel' | 'drum' | 'gm2';

export interface ToneDefinition {
  id: string;
  name: string;
  category: ToneCategory;
  engine: ToneEngine;
  /** MIDI CC 0 Bank Select MSB (0–127) */
  bankMsb: number;
  /** MIDI CC 32 Bank Select LSB (0–127) */
  bankLsb: number;
  /** 0-indexed MIDI Program Change (0–127) */
  program: number;
  tags?: string[];
}

export interface ToneSearchOptions {
  query?: string;
  category?: ToneCategory | 'All';
  /** 1-indexed MIDI channel (1–16) to filter compatible tones */
  channel?: number;
  /** When true, bypasses VR-09 MIDI In Mode 2 channel engine restrictions */
  unlockAll?: boolean;
  engine?: ToneEngine;
}

export type MidiLogDirection = 'tx' | 'rx';
export type MidiLogType = 'note' | 'cc' | 'pc' | 'sysex' | 'clock' | 'other';

export interface MidiLogEntry {
  id: string;
  timestamp: number;
  direction: MidiLogDirection;
  type: MidiLogType;
  /** 1-indexed MIDI channel (1–16) when applicable */
  channel?: number;
  summary: string;
  hex: string;
}

export interface MidiOutputSink {
  sendNoteOn(channel: number, note: number, velocity: number): void;
  sendNoteOff(channel: number, note: number, velocity?: number): void;
  sendCC(channel: number, cc: number, value: number): void;
  /** 14-bit pitch bend value (0–16383, center 8192) */
  sendPitchBend(channel: number, value: number): void;
  sendProgramChange(channel: number, bankMsb: number, bankLsb: number, program: number): void;
  sendSysEx(bytes: Uint8Array): void;
}

export type RolandModel = 'keyboard' | 'synth';

export interface ParsedSysEx {
  model: RolandModel;
  deviceId: number;
  command: 'DT1' | 'RQ1';
  address: number[];
  data: number[];
  checksum: number;
  validChecksum: boolean;
}

export interface SysExParamDef {
  id: string;
  label: string;
  model: RolandModel;
  address: readonly [number, number, number, number];
  min: number;
  max: number;
  defaultValue: number;
}

export interface MidiPortInfo {
  id: string;
  name: string;
  manufacturer: string;
  state: string;
}

export type MidiConnectionStatus =
  | 'disconnected'
  | 'connected'
  | 'demo'
  | 'unsupported'
  | 'error';
