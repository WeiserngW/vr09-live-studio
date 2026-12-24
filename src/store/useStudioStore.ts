import { createStore, type StoreApi } from 'zustand/vanilla';
import { useStore } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import type {
  LayerConfig,
  MidiConnectionStatus,
  MidiLogEntry,
  MidiPortInfo,
  SysExParamDef,
  ToneDefinition,
} from '../midi/types';
import { MidiService, midiService } from '../midi/midiService';
import { MAX_ROUTER_LAYERS, MultiLayerRouter } from '../midi/multiLayerRouter';
import {
  buildDT1,
  buildParamDT1,
  buildRQ1,
  parseRolandSysEx,
  VR09_PARAMS,
} from '../midi/rolandSysex';
import { DEFAULT_BPM, TapTempoEngine } from '../midi/tapTempo';
import { VR09_TONES } from '../midi/vr09Tones';
import { getToneById } from '../midi/vr09Tones';
import {
  DEFAULT_EFFECTS_STATE,
  DEFAULT_ORGAN_STATE,
  DEFAULT_PRESETS,
  DEFAULT_SETLIST,
  DEFAULT_SETTINGS,
  DEFAULT_SYNTH_STATE,
  type DrawbarTuple,
  type EffectsState,
  type OrganState,
  type PresetType,
  type SetlistItem,
  type StudioBackupV1,
  type StudioPreset,
  type StudioSettings,
  type SynthPartialState,
  type SynthState,
} from './defaultPresets';

export const STORAGE_KEY = 'vr09-studio-v1';
export const MAX_MIDI_LOG_ENTRIES = 200;

const REGISTRATION_BANK_MSB = 85;
const REGISTRATION_BANK_LSB = 0;

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(val)));
}

function registrationProgram(bank = 1, slot = 1): number {
  const b = clamp(bank, 1, 25);
  const s = clamp(slot, 1, 4);
  return (b - 1) * 4 + (s - 1);
}

function cloneLayers(layers: readonly LayerConfig[]): LayerConfig[] {
  return layers.map((l) => ({ ...l }));
}

function shallowEqualRecord(
  a: Record<string, number>,
  b: Record<string, number>,
): boolean {
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  for (let i = 0; i < keysA.length; i++) {
    const k = keysA[i];
    if (a[k] !== b[k]) return false;
  }
  return true;
}

function createSafeStorage(): StateStorage {
  const memory = new Map<string, string>();
  const hasLocalStorage = (): boolean => {
    try {
      return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
    } catch {
      return false;
    }
  };

  return {
    getItem: (name: string): string | null => {
      if (hasLocalStorage()) {
        try {
          return window.localStorage.getItem(name);
        } catch {
          return memory.get(name) ?? null;
        }
      }
      return memory.get(name) ?? null;
    },
    setItem: (name: string, value: string): void => {
      if (hasLocalStorage()) {
        try {
          window.localStorage.setItem(name, value);
          return;
        } catch {
          // fall through to memory
        }
      }
      memory.set(name, value);
    },
    removeItem: (name: string): void => {
      if (hasLocalStorage()) {
        try {
          window.localStorage.removeItem(name);
          return;
        } catch {
          // fall through to memory
        }
      }
      memory.delete(name);
    },
  };
}

export type OrganParamKey = Exclude<keyof OrganState, 'drawbars'>;
export type SynthPartialParamKey = keyof SynthPartialState;
export type EffectParamKey = keyof EffectsState;

export interface StudioState {
  // MIDI runtime status
  midiStatus: MidiConnectionStatus;
  demoMode: boolean;
  midiInputs: MidiPortInfo[];
  midiOutputs: MidiPortInfo[];
  selectedInputId: string | null;
  selectedOutputId: string | null;
  midiLog: MidiLogEntry[];

  // Performance state
  activePresetId: string | null;
  activeMode: PresetType;
  localControlOn: boolean;
  layers: LayerConfig[];
  masterSwell: number;
  globalTranspose: number;
  bpm: number;
  midiClockRunning: boolean;
  activeVoiceCount: number;
  layerVoiceCounts: Record<string, number>;

  // Deep Edit state
  organ: OrganState;
  synth: SynthState;
  effects: EffectsState;

  // Persistent collections
  presets: StudioPreset[];
  setlist: SetlistItem[];
  activeSetlistIndex: number;
  favoriteToneIds: string[];
  customTones: ToneDefinition[];
  settings: StudioSettings;

  // MIDI actions
  initMidi: () => Promise<MidiConnectionStatus>;
  selectMidiInput: (id: string | null) => void;
  selectMidiOutput: (id: string | null) => void;
  setDemoMode: (enabled: boolean) => void;
  clearMidiLog: () => void;

  // Preset actions
  recallPreset: (presetId: string) => boolean;
  savePreset: (preset: StudioPreset) => void;
  saveCurrentAsPreset: (name: string, options?: Partial<StudioPreset>) => StudioPreset;
  deletePreset: (presetId: string) => void;

  // Layer & live control actions
  setLocalControl: (on: boolean) => void;
  setLayerVolume: (layerId: string, volume: number) => void;
  setLayerPan: (layerId: string, pan: number) => void;
  toggleLayerMute: (layerId: string) => void;
  toggleLayerEnabled: (layerId: string) => void;
  toggleLayerLatch: (layerId: string) => void;
  updateLayer: (layerId: string, patch: Partial<LayerConfig>) => void;
  addLayer: (partial?: Partial<LayerConfig>) => LayerConfig | null;
  removeLayer: (layerId: string) => void;
  setMasterSwell: (value: number) => void;
  setGlobalTranspose: (semitones: number) => void;
  setSoftCeiling: (limit: number | null) => void;

  // Organ Deep Edit
  setDrawbar: (index: number, value: number) => void;
  applyDrawbarPreset: (values: readonly number[]) => void;
  setOrganParam: <K extends OrganParamKey>(key: K, value: OrganState[K]) => void;
  applyOrganRecipe: (recipe: 'pro-polish' | 'jimmy-jazz' | 'jon-lord') => void;

  // VA Synth 3-Partial Deep Edit
  setSynthActivePart: (part: 'upper' | 'lower') => void;
  setSynthActivePartial: (partial: 1 | 2 | 3 | 'all') => void;
  setSynthPartialParam: <K extends SynthPartialParamKey>(
    key: K,
    value: SynthPartialState[K],
  ) => void;
  setSynthLfo: (patch: { lfoRate?: number; lfoDepth?: number }) => void;

  // Effects Deep Edit
  setEffectParam: <K extends EffectParamKey>(key: K, value: EffectsState[K]) => void;

  // Sync, Clock, Virtual Keyboard & Panic
  requestSyncRQ1: () => void;
  tapTempo: (nowMs?: number) => number;
  setBpm: (bpm: number) => void;
  toggleMidiClock: () => void;
  triggerVirtualNote: (note: number, velocity: number) => void;
  releaseVirtualNote: (note: number) => void;
  triggerChannelNote: (channel: number, note: number, velocity: number) => void;
  releaseChannelNote: (channel: number, note: number) => void;
  sendChannelTone: (channel: number, toneId: string) => void;
  sendChannelVolume: (channel: number, volume: number) => void;
  sendRawBankPc: (channel: number, bankMsb: number, bankLsb: number, program: number) => void;
  sendRawSysEx: (bytes: Uint8Array) => void;
  panic: () => void;

  // Setlist actions
  addSetlistItem: (item: SetlistItem) => void;
  updateSetlistItem: (id: string, patch: Partial<SetlistItem>) => void;
  removeSetlistItem: (id: string) => void;
  moveSetlistItem: (fromIndex: number, toIndex: number) => void;
  selectSetlistIndex: (index: number) => void;
  nextSong: () => void;
  prevSong: () => void;

  // Favorites, Custom Tones & Settings
  toggleFavoriteTone: (toneId: string) => void;
  addCustomTone: (tone: Omit<ToneDefinition, 'id'>) => ToneDefinition;
  removeCustomTone: (toneId: string) => void;
  updateSettings: (patch: Partial<StudioSettings>) => void;

  // JSON Backup
  exportBackupJson: () => string;
  importBackupJson: (json: string) => { ok: boolean; error?: string };
}

export interface StudioStoreDeps {
  midi: MidiService;
  router: MultiLayerRouter;
  tapTempo: TapTempoEngine;
  persist?: boolean;
}

const ORGAN_PARAM_MAP: Record<OrganParamKey, SysExParamDef> = {
  percussionOn: VR09_PARAMS.organ.percussionOn,
  percussionHarmonic: VR09_PARAMS.organ.percussionHarmonic,
  percussionDecay: VR09_PARAMS.organ.percussionDecay,
  percussionSoft: VR09_PARAMS.organ.percussionSoft,
  vibChorusOn: VR09_PARAMS.organ.vibChorusOn,
  vibChorusType: VR09_PARAMS.organ.vibChorusType,
  keyClick: VR09_PARAMS.organ.keyClick,
  leakage: VR09_PARAMS.organ.leakage,
  organType: VR09_PARAMS.organ.organType,
  rotarySpeed: VR09_PARAMS.organ.rotarySpeed,
  rotaryBrake: VR09_PARAMS.organ.rotaryBrake,
  rotaryType: VR09_PARAMS.organ.rotaryType,
};

const EFFECT_PARAM_MAP: Record<EffectParamKey, SysExParamDef> = {
  overdriveLevel: VR09_PARAMS.effects.overdriveLevel,
  overdriveType: VR09_PARAMS.effects.overdriveType,
  tone: VR09_PARAMS.effects.tone,
  compressor: VR09_PARAMS.effects.compressor,
  mfxSwitch: VR09_PARAMS.effects.mfxSwitch,
  mfxType: VR09_PARAMS.effects.mfxType,
  mfxDepth: VR09_PARAMS.effects.mfxDepth,
  delayLevel: VR09_PARAMS.effects.delayLevel,
  reverbLevel: VR09_PARAMS.effects.reverbLevel,
};

function isValidPreset(item: unknown): item is StudioPreset {
  if (!item || typeof item !== 'object') return false;
  const p = item as Record<string, unknown>;
  if (typeof p.id !== 'string' || typeof p.name !== 'string') return false;
  if (p.type !== 'registration' && p.type !== 'multilayer') return false;
  if (p.layers !== undefined && !Array.isArray(p.layers)) return false;
  return true;
}

function isValidSetlistItem(item: unknown): item is SetlistItem {
  if (!item || typeof item !== 'object') return false;
  const s = item as Record<string, unknown>;
  return (
    typeof s.id === 'string' &&
    typeof s.title === 'string' &&
    typeof s.presetId === 'string'
  );
}

export function createStudioStore(deps: StudioStoreDeps): StoreApi<StudioState> {
  const { midi, router, tapTempo } = deps;
  const shouldPersist = deps.persist ?? true;

  let recallSeq = 0;
  let settleTimer: ReturnType<typeof setTimeout> | null = null;

  const initialPreset = DEFAULT_PRESETS[0];
  const initialLayers = cloneLayers(initialPreset.layers ?? []);
  router.setLayers(initialLayers);

  const storeCreator = (
    set: StoreApi<StudioState>['setState'],
    get: StoreApi<StudioState>['getState'],
  ): StudioState => {
    const syncVoiceMetrics = () => {
      set({
        activeVoiceCount: router.getActiveVoiceCount(),
        layerVoiceCounts: router.getLayerVoiceCounts(),
      });
    };

    const sendSysExParam = (param: SysExParamDef, rawValue: number | boolean) => {
      const numeric = typeof rawValue === 'boolean' ? (rawValue ? 1 : 0) : rawValue;
      const packet = buildParamDT1(param, numeric, get().settings.deviceId);
      midi.sendSysEx(packet);
    };

    const dispatchLayerToneAndMix = (layer: LayerConfig) => {
      const tone = getToneById(layer.toneId);
      if (tone) {
        midi.sendProgramChange(layer.channel, tone.bankMsb, tone.bankLsb, tone.program);
      }
      midi.sendCC(layer.channel, 7, layer.volume);
      midi.sendCC(layer.channel, 10, layer.pan);
    };

    return {
      // MIDI runtime
      midiStatus: midi.getStatus(),
      demoMode: midi.isDemoMode(),
      midiInputs: midi.getInputs(),
      midiOutputs: midi.getOutputs(),
      selectedInputId: midi.getSelectedInputId(),
      selectedOutputId: midi.getSelectedOutputId(),
      midiLog: [],

      // Performance state
      activePresetId: initialPreset.id,
      activeMode: initialPreset.type,
      localControlOn: false,
      layers: initialLayers,
      masterSwell: 100,
      globalTranspose: 0,
      bpm: initialPreset.bpm ?? DEFAULT_BPM,
      midiClockRunning: false,
      activeVoiceCount: 0,
      layerVoiceCounts: router.getLayerVoiceCounts(),

      // Deep edit state
      organ: {
        ...DEFAULT_ORGAN_STATE,
        drawbars: [...DEFAULT_ORGAN_STATE.drawbars] as DrawbarTuple,
      },
      synth: {
        ...DEFAULT_SYNTH_STATE,
        partials: [
          { ...DEFAULT_SYNTH_STATE.partials[0] },
          { ...DEFAULT_SYNTH_STATE.partials[1] },
          { ...DEFAULT_SYNTH_STATE.partials[2] },
        ],
      },
      effects: { ...DEFAULT_EFFECTS_STATE },

      // Persistent collections
      presets: DEFAULT_PRESETS.map((p) => ({
        ...p,
        layers: p.layers ? cloneLayers(p.layers) : undefined,
        drawbars: p.drawbars ? [...p.drawbars] : undefined,
        effects: p.effects ? { ...p.effects } : undefined,
      })),
      setlist: DEFAULT_SETLIST.map((s) => ({ ...s })),
      activeSetlistIndex: 0,
      favoriteToneIds: [],
      customTones: [],
      settings: { ...DEFAULT_SETTINGS },

      // --- MIDI Actions ---
      initMidi: async () => {
        const status = await midi.init();
        set({
          midiStatus: status,
          demoMode: midi.isDemoMode(),
          midiInputs: midi.getInputs(),
          midiOutputs: midi.getOutputs(),
          selectedInputId: midi.getSelectedInputId(),
          selectedOutputId: midi.getSelectedOutputId(),
        });
        return status;
      },

      selectMidiInput: (id) => {
        midi.selectInput(id);
        set({
          selectedInputId: midi.getSelectedInputId(),
          midiStatus: midi.getStatus(),
          demoMode: midi.isDemoMode(),
        });
      },

      selectMidiOutput: (id) => {
        midi.selectOutput(id);
        set({
          selectedOutputId: midi.getSelectedOutputId(),
          midiStatus: midi.getStatus(),
          demoMode: midi.isDemoMode(),
        });
      },

      setDemoMode: (enabled) => {
        midi.setDemoMode(enabled);
        set({
          demoMode: midi.isDemoMode(),
          midiStatus: midi.getStatus(),
        });
      },

      clearMidiLog: () => set({ midiLog: [] }),

      // --- Preset Recall State Machine ---
      recallPreset: (presetId) => {
        const preset = get().presets.find((p) => p.id === presetId);
        if (!preset) return false;

        const seq = ++recallSeq;
        if (settleTimer !== null) {
          clearTimeout(settleTimer);
          settleTimer = null;
        }
        midi.clearSysExQueue();

        const { settings } = get();
        const controlCh = clamp(settings.controlChannel, 1, 16);

        if (!settings.transposeLocked && get().globalTranspose !== 0) {
          router.setGlobalTranspose(0);
          set({ globalTranspose: 0 });
        }

        if (preset.bpm !== undefined) {
          tapTempo.setBpm(preset.bpm);
          set({ bpm: tapTempo.getBpm() });
        }

        set({
          activePresetId: preset.id,
          activeMode: preset.type,
        });

        if (preset.type === 'registration') {
          router.setEnabled(false);
          syncVoiceMetrics();

          if (settings.autoLocalControl) {
            midi.sendLocalControl(controlCh, true);
            set({ localControlOn: true });
          }

          const program = registrationProgram(
            preset.registrationBank ?? 1,
            preset.registrationSlot ?? 1,
          );
          midi.sendProgramChange(
            controlCh,
            REGISTRATION_BANK_MSB,
            REGISTRATION_BANK_LSB,
            program,
          );
          return true;
        }

        // Multi-Layer preset
        const applyMultilayer = () => {
          if (seq !== recallSeq) return;

          const currentSettings = get().settings;
          const ch = clamp(currentSettings.controlChannel, 1, 16);

          router.setEnabled(true);

          if (currentSettings.autoLocalControl) {
            midi.sendLocalControl(ch, false);
            set({ localControlOn: false });
          }

          const nextLayers = cloneLayers(preset.layers ?? []);
          router.setLayers(nextLayers);
          set({ layers: nextLayers });
          syncVoiceMetrics();

          for (const layer of nextLayers) {
            dispatchLayerToneAndMix(layer);
          }

          if (preset.drawbars && preset.drawbars.length === 9) {
            const clampedBars = preset.drawbars.map((v) => clamp(v, 0, 8)) as DrawbarTuple;
            set((state) => ({
              organ: { ...state.organ, drawbars: clampedBars },
            }));
            for (let i = 0; i < 9; i++) {
              sendSysExParam(VR09_PARAMS.organ.drawbars[i], clampedBars[i]);
            }
          }

          if (preset.effects) {
            const nextEffects: EffectsState = {
              ...get().effects,
              ...preset.effects,
            };
            set({ effects: nextEffects });
            for (const key of Object.keys(preset.effects) as EffectParamKey[]) {
              const paramDef = EFFECT_PARAM_MAP[key];
              const value = preset.effects[key];
              if (paramDef && value !== undefined) {
                sendSysExParam(paramDef, value);
              }
            }
          }
        };

        if (
          preset.registrationBank !== undefined &&
          preset.registrationSlot !== undefined
        ) {
          router.setEnabled(false);
          syncVoiceMetrics();
          const baseProgram = registrationProgram(
            preset.registrationBank,
            preset.registrationSlot,
          );
          midi.sendProgramChange(
            controlCh,
            REGISTRATION_BANK_MSB,
            REGISTRATION_BANK_LSB,
            baseProgram,
          );
          const delayMs = Math.max(0, settings.registrationSettleMs);
          settleTimer = setTimeout(() => {
            settleTimer = null;
            applyMultilayer();
          }, delayMs);
        } else {
          applyMultilayer();
        }

        return true;
      },

      savePreset: (preset) => {
        set((state) => {
          const idx = state.presets.findIndex((p) => p.id === preset.id);
          const copy: StudioPreset = {
            ...preset,
            layers: preset.layers ? cloneLayers(preset.layers) : undefined,
            drawbars: preset.drawbars ? [...preset.drawbars] : undefined,
            effects: preset.effects ? { ...preset.effects } : undefined,
          };
          if (idx >= 0) {
            const next = [...state.presets];
            next[idx] = copy;
            return { presets: next };
          }
          return { presets: [...state.presets, copy] };
        });
      },

      saveCurrentAsPreset: (name, options = {}) => {
        const state = get();
        const preset: StudioPreset = {
          id: options.id ?? `preset-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name,
          type: options.type ?? state.activeMode,
          category: options.category ?? 'User',
          color: options.color ?? '#38bdf8',
          notes: options.notes,
          registrationBank: options.registrationBank,
          registrationSlot: options.registrationSlot,
          layers: cloneLayers(state.layers),
          drawbars: [...state.organ.drawbars],
          effects: { ...state.effects },
          bpm: state.bpm,
        };
        get().savePreset(preset);
        set({ activePresetId: preset.id });
        return preset;
      },

      deletePreset: (presetId) => {
        set((state) => ({
          presets: state.presets.filter((p) => p.id !== presetId),
          activePresetId: state.activePresetId === presetId ? null : state.activePresetId,
        }));
      },

      // --- Layer & Live Controls ---
      setLocalControl: (on) => {
        const controlCh = clamp(get().settings.controlChannel, 1, 16);
        midi.sendLocalControl(controlCh, on);
        set({ localControlOn: on });
      },

      setLayerVolume: (layerId, volume) => {
        const clamped = clamp(volume, 0, 127);
        let targetChannel: number | null = null;
        const nextLayers = get().layers.map((l) => {
          if (l.id === layerId) {
            targetChannel = l.channel;
            return { ...l, volume: clamped };
          }
          return l;
        });
        set({ layers: nextLayers });
        router.setLayers(nextLayers);
        if (targetChannel !== null) {
          midi.sendCC(targetChannel, 7, clamped);
        }
      },

      setLayerPan: (layerId, pan) => {
        const clamped = clamp(pan, 0, 127);
        let targetChannel: number | null = null;
        const nextLayers = get().layers.map((l) => {
          if (l.id === layerId) {
            targetChannel = l.channel;
            return { ...l, pan: clamped };
          }
          return l;
        });
        set({ layers: nextLayers });
        router.setLayers(nextLayers);
        if (targetChannel !== null) {
          midi.sendCC(targetChannel, 10, clamped);
        }
      },

      toggleLayerMute: (layerId) => {
        const nextLayers = get().layers.map((l) =>
          l.id === layerId ? { ...l, muted: !l.muted } : l,
        );
        set({ layers: nextLayers });
        router.setLayers(nextLayers);
        syncVoiceMetrics();
      },

      toggleLayerEnabled: (layerId) => {
        const nextLayers = get().layers.map((l) =>
          l.id === layerId ? { ...l, enabled: !l.enabled } : l,
        );
        set({ layers: nextLayers });
        router.setLayers(nextLayers);
        syncVoiceMetrics();
      },

      toggleLayerLatch: (layerId) => {
        let turnedOff = false;
        const nextLayers = get().layers.map((l) => {
          if (l.id === layerId) {
            if (l.latch) turnedOff = true;
            return { ...l, latch: !l.latch };
          }
          return l;
        });
        if (turnedOff) {
          router.releaseLayerLatch(layerId);
        }
        set({ layers: nextLayers });
        router.setLayers(nextLayers);
        syncVoiceMetrics();
      },

      updateLayer: (layerId, patch) => {
        let updated: LayerConfig | null = null;
        let prev: LayerConfig | null = null;
        const nextLayers = get().layers.map((l) => {
          if (l.id === layerId) {
            prev = l;
            updated = { ...l, ...patch };
            return updated;
          }
          return l;
        });
        if (!updated || !prev) return;

        const u: LayerConfig = updated;
        const p: LayerConfig = prev;

        if (p.latch && !u.latch) {
          router.releaseLayerLatch(layerId);
        }

        set({ layers: nextLayers });
        router.setLayers(nextLayers);
        syncVoiceMetrics();

        if (u.toneId !== p.toneId || u.channel !== p.channel) {
          const tone = getToneById(u.toneId);
          if (tone) {
            midi.sendProgramChange(u.channel, tone.bankMsb, tone.bankLsb, tone.program);
          }
        }
        if (u.volume !== p.volume || u.channel !== p.channel) {
          midi.sendCC(u.channel, 7, clamp(u.volume, 0, 127));
        }
        if (u.pan !== p.pan || u.channel !== p.channel) {
          midi.sendCC(u.channel, 10, clamp(u.pan, 0, 127));
        }
      },

      addLayer: (partial = {}) => {
        const current = get().layers;
        if (current.length >= MAX_ROUTER_LAYERS) return null;

        const usedChannels = new Set(current.map((l) => l.channel));
        const preferredOrder = [4, 3, 1, 2, 5, 6, 7, 8, 9, 12, 13, 14, 15, 11];
        const nextChannel =
          partial.channel ?? preferredOrder.find((ch) => !usedChannels.has(ch)) ?? 5;

        const defaultToneId =
          nextChannel >= 1 && nextChannel <= 4
            ? 'vr09-pad-warm'
            : nextChannel === 11
              ? 'vr09-drum-standard'
              : 'gm2-090';

        const newLayer: LayerConfig = {
          id: partial.id ?? `layer-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: partial.name ?? `Layer ${current.length + 1}`,
          enabled: partial.enabled ?? true,
          muted: partial.muted ?? false,
          channel: nextChannel,
          toneId: partial.toneId ?? defaultToneId,
          volume: partial.volume ?? 100,
          pan: partial.pan ?? 64,
          lowNote: partial.lowNote ?? 21,
          highNote: partial.highNote ?? 108,
          transpose: partial.transpose ?? 0,
          velMin: partial.velMin ?? 1,
          velMax: partial.velMax ?? 127,
          voiceMode: partial.voiceMode ?? 'poly',
          voiceCap: partial.voiceCap ?? 8,
          priority: partial.priority ?? 'normal',
          latch: partial.latch ?? false,
          passSustain: partial.passSustain ?? true,
          passSwell: partial.passSwell ?? false,
          passPitchBend: partial.passPitchBend ?? true,
          passMod: partial.passMod ?? true,
        };

        const nextLayers = [...current, newLayer];
        set({ layers: nextLayers });
        router.setLayers(nextLayers);
        dispatchLayerToneAndMix(newLayer);
        syncVoiceMetrics();
        return newLayer;
      },

      removeLayer: (layerId) => {
        const nextLayers = get().layers.filter((l) => l.id !== layerId);
        set({ layers: nextLayers });
        router.setLayers(nextLayers);
        syncVoiceMetrics();
      },

      setMasterSwell: (value) => {
        const clamped = clamp(value, 0, 127);
        set({ masterSwell: clamped });
        router.sendMasterSwell(clamped);
      },

      setGlobalTranspose: (semitones) => {
        const clamped = clamp(semitones, -12, 12);
        set({ globalTranspose: clamped });
        router.setGlobalTranspose(clamped);
        syncVoiceMetrics();
      },

      setSoftCeiling: (limit) => {
        const normalized = limit === null ? null : Math.max(1, Math.round(limit));
        router.setSoftCeiling(normalized);
        set((state) => ({
          settings: { ...state.settings, softCeiling: normalized },
        }));
        syncVoiceMetrics();
      },

      // --- Organ Deep Edit ---
      setDrawbar: (index, value) => {
        if (index < 0 || index > 8) return;
        const clamped = clamp(value, 0, 8);
        set((state) => {
          const drawbars = [...state.organ.drawbars] as DrawbarTuple;
          drawbars[index] = clamped;
          return { organ: { ...state.organ, drawbars } };
        });
        sendSysExParam(VR09_PARAMS.organ.drawbars[index], clamped);
      },

      applyDrawbarPreset: (values) => {
        if (values.length < 9) return;
        const clamped = values.slice(0, 9).map((v) => clamp(v, 0, 8)) as DrawbarTuple;
        set((state) => ({
          organ: { ...state.organ, drawbars: clamped },
        }));
        for (let i = 0; i < 9; i++) {
          sendSysExParam(VR09_PARAMS.organ.drawbars[i], clamped[i]);
        }
      },

      setOrganParam: (key, value) => {
        set((state) => ({
          organ: { ...state.organ, [key]: value },
        }));
        const paramDef = ORGAN_PARAM_MAP[key];
        if (paramDef) {
          sendSysExParam(paramDef, value as number | boolean);
        }
      },

      applyOrganRecipe: (recipe) => {
        const s = get();
        const organLayer = s.layers.find((l) => {
          const t = VR09_TONES.find((tone) => tone.id === l.toneId);
          return t?.category === 'Organ' || l.channel === 4;
        });

        if (recipe === 'pro-polish') {
          if (organLayer) s.setLayerVolume(organLayer.id, 90);
          s.setOrganParam('keyClick', 7);
          s.setOrganParam('leakage', 5);
          s.setOrganParam('rotaryType', 2); // Twin Rotary
          s.setEffectParam('overdriveLevel', 36);
        } else if (recipe === 'jimmy-jazz') {
          if (organLayer) s.setLayerVolume(organLayer.id, 92);
          s.applyDrawbarPreset([8, 8, 8, 0, 0, 0, 0, 0, 0]);
          s.setOrganParam('organType', 0);
          s.setOrganParam('percussionOn', true);
          s.setOrganParam('percussionHarmonic', 1); // 3rd
          s.setOrganParam('percussionDecay', 1); // Fast
          s.setOrganParam('percussionSoft', true);
          s.setOrganParam('vibChorusOn', true);
          s.setOrganParam('vibChorusType', 2); // V3
          s.setOrganParam('rotarySpeed', 0); // Slow
          s.setOrganParam('keyClick', 8);
          s.setOrganParam('leakage', 6);
          s.setEffectParam('overdriveLevel', 18);
        } else if (recipe === 'jon-lord') {
          if (organLayer) s.setLayerVolume(organLayer.id, 88);
          s.applyDrawbarPreset([8, 8, 8, 8, 6, 6, 6, 6, 8]);
          s.setOrganParam('organType', 1); // Rock
          s.setOrganParam('percussionOn', false);
          s.setOrganParam('vibChorusOn', false);
          s.setOrganParam('rotaryType', 2); // Twin Rotary
          s.setOrganParam('rotarySpeed', 1); // Fast
          s.setOrganParam('keyClick', 9);
          s.setOrganParam('leakage', 7);
          s.setEffectParam('overdriveLevel', 74);
        }
      },

      // --- VA Synth 3-Partial Deep Edit ---
      setSynthActivePart: (part) =>
        set((state) => ({
          synth: { ...state.synth, activePart: part },
        })),

      setSynthActivePartial: (partial) =>
        set((state) => ({
          synth: { ...state.synth, activePartial: partial },
        })),

      setSynthPartialParam: (key, value) => {
        const { synth, settings } = get();
        const indices: (0 | 1 | 2)[] =
          synth.activePartial === 'all'
            ? [0, 1, 2]
            : [((synth.activePartial - 1) as 0 | 1 | 2)];

        set((state) => {
          const nextPartials = [
            { ...state.synth.partials[0] },
            { ...state.synth.partials[1] },
            { ...state.synth.partials[2] },
          ] as [SynthPartialState, SynthPartialState, SynthPartialState];

          for (const idx of indices) {
            nextPartials[idx] = { ...nextPartials[idx], [key]: value };
          }
          return { synth: { ...state.synth, partials: nextPartials } };
        });

        const partOffset = synth.activePart === 'lower' ? 1 : 0;
        const numeric = typeof value === 'boolean' ? (value ? 1 : 0) : (value as number);
        for (const idx of indices) {
          const paramDef = VR09_PARAMS.synth.partials[idx][key];
          if (paramDef) {
            const addr: [number, number, number, number] = [
              paramDef.address[0],
              paramDef.address[1] + partOffset,
              paramDef.address[2],
              paramDef.address[3],
            ];
            midi.sendSysEx(
              buildParamDT1(
                { ...paramDef, address: addr },
                numeric,
                settings.deviceId,
              ),
            );
          }
        }
      },

      setSynthLfo: (patch) => {
        const { synth, settings } = get();
        const nextRate =
          patch.lfoRate !== undefined ? clamp(patch.lfoRate, 0, 127) : synth.lfoRate;
        const nextDepth =
          patch.lfoDepth !== undefined ? clamp(patch.lfoDepth, 0, 127) : synth.lfoDepth;

        set((state) => ({
          synth: {
            ...state.synth,
            lfoRate: nextRate,
            lfoDepth: nextDepth,
          },
        }));

        const partOffset = synth.activePart === 'lower' ? 1 : 0;
        if (patch.lfoRate !== undefined) {
          const def = VR09_PARAMS.synth.lfoRate;
          const addr: [number, number, number, number] = [
            def.address[0],
            def.address[1] + partOffset,
            def.address[2],
            def.address[3],
          ];
          midi.sendSysEx(buildDT1(def.model, addr, [nextRate], settings.deviceId));
        }
        if (patch.lfoDepth !== undefined) {
          const def = VR09_PARAMS.synth.lfoDepth;
          const addr: [number, number, number, number] = [
            def.address[0],
            def.address[1] + partOffset,
            def.address[2],
            def.address[3],
          ];
          midi.sendSysEx(buildDT1(def.model, addr, [nextDepth], settings.deviceId));
        }
      },

      // --- Effects Deep Edit ---
      setEffectParam: (key, value) => {
        set((state) => ({
          effects: { ...state.effects, [key]: value },
        }));
        const paramDef = EFFECT_PARAM_MAP[key];
        if (paramDef) {
          sendSysExParam(paramDef, value as number | boolean);
        }
      },

      // --- Sync, Clock, Virtual Keyboard & Panic ---
      requestSyncRQ1: () => {
        const deviceId = get().settings.deviceId;
        // Organ + Drawbars block (0x10 0x00 0x00 0x00, size 0x12)
        midi.sendSysEx(
          buildRQ1('keyboard', [0x10, 0x00, 0x00, 0x00], [0x00, 0x00, 0x00, 0x12], deviceId),
        );
        // Rotary block (0x10 0x00 0x01 0x00, size 0x03)
        midi.sendSysEx(
          buildRQ1('keyboard', [0x10, 0x00, 0x01, 0x00], [0x00, 0x00, 0x00, 0x03], deviceId),
        );
        // Effects block (0x10 0x00 0x02 0x00, size 0x09)
        midi.sendSysEx(
          buildRQ1('keyboard', [0x10, 0x00, 0x02, 0x00], [0x00, 0x00, 0x00, 0x09], deviceId),
        );
      },

      tapTempo: (nowMs) => {
        const bpm = tapTempo.tap(nowMs);
        set({ bpm });
        return bpm;
      },

      setBpm: (bpm) => {
        tapTempo.setBpm(bpm);
        set({ bpm: tapTempo.getBpm() });
      },

      toggleMidiClock: () => {
        if (tapTempo.isClockRunning()) {
          tapTempo.stopClock();
          set({ midiClockRunning: false });
        } else {
          tapTempo.startClock((byte) => {
            midi.sendRealtime(byte);
          });
          set({ midiClockRunning: true });
        }
      },

      triggerVirtualNote: (note, velocity) => {
        router.triggerVirtualNote(note, velocity);
        syncVoiceMetrics();
      },

      releaseVirtualNote: (note) => {
        router.releaseVirtualNote(note);
        syncVoiceMetrics();
      },

      triggerChannelNote: (channel, note, velocity) => {
        midi.sendNoteOn(channel, note, velocity);
      },

      releaseChannelNote: (channel, note) => {
        midi.sendNoteOff(channel, note, 0);
      },

      sendChannelTone: (channel, toneId) => {
        const tone =
          VR09_TONES.find((t) => t.id === toneId) ??
          get().customTones.find((t) => t.id === toneId);
        if (tone) {
          midi.sendProgramChange(channel, tone.bankMsb, tone.bankLsb, tone.program);
        }
      },

      sendChannelVolume: (channel, volume) => {
        midi.sendCC(channel, 7, Math.max(0, Math.min(127, Math.round(volume))));
      },

      sendRawBankPc: (channel, bankMsb, bankLsb, program) => {
        midi.sendProgramChange(
          clamp(channel, 1, 16),
          clamp(bankMsb, 0, 127),
          clamp(bankLsb, 0, 127),
          clamp(program, 0, 127),
        );
      },

      sendRawSysEx: (bytes) => {
        midi.sendSysEx(bytes);
      },

      panic: () => {
        router.panic();
        midi.sendPanicAllChannels();
        syncVoiceMetrics();
      },

      // --- Setlist ---
      addSetlistItem: (item) =>
        set((state) => ({
          setlist: [...state.setlist, { ...item }],
        })),

      updateSetlistItem: (id, patch) =>
        set((state) => ({
          setlist: state.setlist.map((s) => (s.id === id ? { ...s, ...patch } : s)),
        })),

      removeSetlistItem: (id) =>
        set((state) => {
          const next = state.setlist.filter((s) => s.id !== id);
          const nextIdx =
            next.length === 0 ? 0 : Math.min(state.activeSetlistIndex, next.length - 1);
          return { setlist: next, activeSetlistIndex: nextIdx };
        }),

      moveSetlistItem: (fromIndex, toIndex) =>
        set((state) => {
          if (
            fromIndex < 0 ||
            fromIndex >= state.setlist.length ||
            toIndex < 0 ||
            toIndex >= state.setlist.length ||
            fromIndex === toIndex
          ) {
            return state;
          }
          const next = [...state.setlist];
          const [moved] = next.splice(fromIndex, 1);
          next.splice(toIndex, 0, moved);
          return { setlist: next };
        }),

      selectSetlistIndex: (index) => {
        const list = get().setlist;
        if (list.length === 0) return;
        const clamped = clamp(index, 0, list.length - 1);
        set({ activeSetlistIndex: clamped });
        const song = list[clamped];
        if (song) {
          get().recallPreset(song.presetId);
          if (song.bpm !== undefined) {
            get().setBpm(song.bpm);
          }
        }
      },

      nextSong: () => {
        const { setlist, activeSetlistIndex } = get();
        if (setlist.length === 0) return;
        const nextIdx = Math.min(setlist.length - 1, activeSetlistIndex + 1);
        get().selectSetlistIndex(nextIdx);
      },

      prevSong: () => {
        const { setlist, activeSetlistIndex } = get();
        if (setlist.length === 0) return;
        const prevIdx = Math.max(0, activeSetlistIndex - 1);
        get().selectSetlistIndex(prevIdx);
      },

      // --- Favorites, Custom Tones & Settings ---
      toggleFavoriteTone: (toneId) =>
        set((state) => {
          const exists = state.favoriteToneIds.includes(toneId);
          return {
            favoriteToneIds: exists
              ? state.favoriteToneIds.filter((id) => id !== toneId)
              : [...state.favoriteToneIds, toneId],
          };
        }),

      addCustomTone: (toneInput) => {
        const created: ToneDefinition = {
          ...toneInput,
          id: `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        };
        set((state) => ({
          customTones: [created, ...state.customTones],
          favoriteToneIds: state.favoriteToneIds.includes(created.id)
            ? state.favoriteToneIds
            : [...state.favoriteToneIds, created.id],
        }));
        return created;
      },

      removeCustomTone: (toneId) =>
        set((state) => ({
          customTones: state.customTones.filter((t) => t.id !== toneId),
          favoriteToneIds: state.favoriteToneIds.filter((id) => id !== toneId),
        })),

      updateSettings: (patch) => {
        const next: StudioSettings = { ...get().settings, ...patch };
        let shouldSyncVoices = false;
        if (patch.primaryInputChannel !== undefined) {
          router.setPrimaryInputChannel(next.primaryInputChannel);
          shouldSyncVoices = true;
        }
        if (patch.softCeiling !== undefined) {
          router.setSoftCeiling(next.softCeiling);
          shouldSyncVoices = true;
        }
        if (
          patch.expressionCurve !== undefined ||
          patch.expressionMin !== undefined ||
          patch.expressionMax !== undefined
        ) {
          router.setExpressionConfig({
            curve: next.expressionCurve,
            min: next.expressionMin,
            max: next.expressionMax,
          });
        }
        set({ settings: next });
        if (shouldSyncVoices) {
          syncVoiceMetrics();
        }
      },

      // --- JSON Backup ---
      exportBackupJson: () => {
        const { presets, setlist, favoriteToneIds, customTones, settings } = get();
        const payload: StudioBackupV1 = {
          version: 1,
          exportedAt: new Date().toISOString(),
          presets,
          setlist,
          favoriteToneIds,
          customTones,
          settings,
        };
        return JSON.stringify(payload, null, 2);
      },

      importBackupJson: (json) => {
        let parsed: unknown;
        try {
          parsed = JSON.parse(json);
        } catch {
          return { ok: false, error: 'Invalid JSON syntax.' };
        }

        if (!parsed || typeof parsed !== 'object') {
          return { ok: false, error: 'Backup root must be a JSON object.' };
        }

        const obj = parsed as Record<string, unknown>;
        if (obj.version !== 1) {
          return { ok: false, error: `Unsupported backup version: ${String(obj.version)}.` };
        }

        if (!Array.isArray(obj.presets) || !obj.presets.every(isValidPreset)) {
          return { ok: false, error: 'Backup contains an invalid presets array.' };
        }

        if (!Array.isArray(obj.setlist) || !obj.setlist.every(isValidSetlistItem)) {
          return { ok: false, error: 'Backup contains an invalid setlist array.' };
        }

        if (
          !Array.isArray(obj.favoriteToneIds) ||
          !obj.favoriteToneIds.every((id) => typeof id === 'string')
        ) {
          return { ok: false, error: 'Backup contains an invalid favoriteToneIds array.' };
        }

        if (!obj.settings || typeof obj.settings !== 'object') {
          return { ok: false, error: 'Backup is missing settings object.' };
        }

        const mergedSettings: StudioSettings = {
          ...DEFAULT_SETTINGS,
          ...(obj.settings as Partial<StudioSettings>),
        };

        router.setPrimaryInputChannel(mergedSettings.primaryInputChannel);
        router.setSoftCeiling(mergedSettings.softCeiling);
        router.setExpressionConfig({
          curve: mergedSettings.expressionCurve,
          min: mergedSettings.expressionMin,
          max: mergedSettings.expressionMax,
        });

        const importedCustomTones = Array.isArray(obj.customTones)
          ? (obj.customTones as ToneDefinition[]).filter(
              (t) => t && typeof t.id === 'string' && typeof t.name === 'string',
            )
          : [];

        set({
          presets: obj.presets.map((p) => ({
            ...p,
            layers: p.layers ? cloneLayers(p.layers) : undefined,
            drawbars: p.drawbars ? [...p.drawbars] : undefined,
            effects: p.effects ? { ...p.effects } : undefined,
          })),
          setlist: obj.setlist.map((s) => ({ ...s })),
          favoriteToneIds: [...obj.favoriteToneIds],
          customTones: importedCustomTones,
          settings: mergedSettings,
          activeSetlistIndex: 0,
        });

        return { ok: true };
      },
    };
  };

  const store: StoreApi<StudioState> = shouldPersist
    ? createStore<StudioState>()(
        persist(storeCreator, {
          name: STORAGE_KEY,
          storage: createJSONStorage(() => createSafeStorage()),
          partialize: (state) => ({
            presets: state.presets,
            setlist: state.setlist,
            favoriteToneIds: state.favoriteToneIds,
            customTones: state.customTones,
            settings: state.settings,
            activePresetId: state.activePresetId,
            activeSetlistIndex: state.activeSetlistIndex,
          }),
          merge: (persistedState, currentState) => {
            const p = (persistedState ?? {}) as Partial<StudioState>;
            const mergedSettings: StudioSettings = {
              ...DEFAULT_SETTINGS,
              ...(p.settings ?? {}),
            };
            const mergedPresets = p.presets ?? currentState.presets;
            const activePresetId =
              p.activePresetId !== undefined
                ? p.activePresetId
                : currentState.activePresetId;
            const active = mergedPresets.find((preset) => preset.id === activePresetId);

            if (active) {
              const isMultilayer = active.type === 'multilayer';
              const nextLayers =
                isMultilayer && active.layers
                  ? cloneLayers(active.layers)
                  : currentState.layers;
              return {
                ...currentState,
                ...p,
                settings: mergedSettings,
                presets: mergedPresets,
                activePresetId,
                activeMode: active.type,
                localControlOn: !isMultilayer,
                layers: nextLayers,
              };
            }

            return {
              ...currentState,
              ...p,
              settings: mergedSettings,
            };
          },
          onRehydrateStorage: () => (state) => {
            if (!state) return;
            router.setPrimaryInputChannel(state.settings.primaryInputChannel);
            router.setSoftCeiling(state.settings.softCeiling);
            router.setExpressionConfig({
              curve: state.settings.expressionCurve,
              min: state.settings.expressionMin,
              max: state.settings.expressionMax,
            });
            const active = state.presets.find((p) => p.id === state.activePresetId);
            if (active) {
              const isMultilayer = active.type === 'multilayer';
              router.setEnabled(isMultilayer);
              if (isMultilayer && active.layers) {
                router.setLayers(cloneLayers(active.layers));
              }
            }
          },
        }),
      )
    : createStore<StudioState>()(storeCreator);

  // Wire MIDI runtime listeners
  midi.onStatusChange((status) => {
    store.setState({ midiStatus: status, demoMode: midi.isDemoMode() });
  });

  midi.onPortsChange(() => {
    store.setState({
      midiInputs: midi.getInputs(),
      midiOutputs: midi.getOutputs(),
      selectedInputId: midi.getSelectedInputId(),
      selectedOutputId: midi.getSelectedOutputId(),
    });
  });

  midi.onLog((entry) => {
    if (entry.type === 'clock') return;
    store.setState((state) => {
      const next = [...state.midiLog, entry];
      if (next.length > MAX_MIDI_LOG_ENTRIES) {
        next.splice(0, next.length - MAX_MIDI_LOG_ENTRIES);
      }
      return { midiLog: next };
    });
  });

  // Passive RX handler: route notes/CCs to MultiLayerRouter + sync incoming CCs & Roland DT1 SysEx
  midi.onMessage((data) => {
    router.handleIncomingMidi(data);

    // Only update voice counts when they actually changed (avoids re-renders on 0xFE Active Sensing / CC sweeps)
    const nextVoiceCount = router.getActiveVoiceCount();
    const nextLayerVoiceCounts = router.getLayerVoiceCounts();
    const current = store.getState();
    if (
      nextVoiceCount !== current.activeVoiceCount ||
      !shallowEqualRecord(nextLayerVoiceCounts, current.layerVoiceCounts)
    ) {
      store.setState({
        activeVoiceCount: nextVoiceCount,
        layerVoiceCounts: nextLayerVoiceCounts,
      });
    }

    if (data.length === 0) return;

    // Passive CC sync: CC 11 on primaryInputChannel -> masterSwell; CC 7 / CC 10 on active layer channels -> layer volume/pan
    const status = data[0];
    if ((status & 0xf0) === 0xb0 && data.length >= 3) {
      const ch = (status & 0x0f) + 1;
      const cc = data[1] & 0x7f;
      const val = data[2] & 0x7f;
      const state = store.getState();

      if (cc === 11 && ch === state.settings.primaryInputChannel) {
        if (state.masterSwell !== val) {
          store.setState({ masterSwell: val });
        }
      } else if (cc === 7 || cc === 10) {
        const field = cc === 7 ? 'volume' : 'pan';
        let changed = false;
        const nextLayers = state.layers.map((layer) => {
          if (layer.channel === ch && layer[field] !== val) {
            changed = true;
            return { ...layer, [field]: val };
          }
          return layer;
        });
        if (changed) {
          store.setState({ layers: nextLayers });
          router.setLayers(nextLayers);
        }
      }
      return;
    }

    if (status === 0xf0) {
      const parsed = parseRolandSysEx(data);
      if (!parsed || !parsed.validChecksum || parsed.command !== 'DT1') return;
      if (parsed.address.length !== 4) return;

      const [a0, a1, a2, a3] = parsed.address;

      // VA Synth 3-Partial & Common LFO DT1 sync: Model 0x00 0x00 0x71, Address 19 01/02 (00|20..22) xx
      if (parsed.model === 'synth') {
        if (a0 !== 0x19 || (a1 !== 0x01 && a1 !== 0x02)) return;
        const expectedPartByte = store.getState().synth.activePart === 'upper' ? 0x01 : 0x02;
        if (a1 !== expectedPartByte) return;

        if (a2 === 0x00) {
          store.setState((state) => {
            let lfoRate = state.synth.lfoRate;
            let lfoDepth = state.synth.lfoDepth;
            for (let i = 0; i < parsed.data.length; i++) {
              const offset = a3 + i;
              const val = parsed.data[i];
              if (offset === 0x10) lfoRate = clamp(val, 0, 127);
              else if (offset === 0x11) lfoDepth = clamp(val, 0, 127);
            }
            return { synth: { ...state.synth, lfoRate, lfoDepth } };
          });
          return;
        }

        const partialIdx = a2 - 0x20;
        if (partialIdx < 0 || partialIdx > 2) return;

        store.setState((state) => {
          const nextPartials = [
            { ...state.synth.partials[0] },
            { ...state.synth.partials[1] },
            { ...state.synth.partials[2] },
          ] as [SynthPartialState, SynthPartialState, SynthPartialState];

          const target = nextPartials[partialIdx];
          for (let i = 0; i < parsed.data.length; i++) {
            const offset = a3 + i;
            const val = parsed.data[i];
            if (offset === 0x00) target.wave = clamp(val, 0, 6);
            else if (offset === 0x01) target.waveVariation = clamp(val, 0, 2);
            else if (offset === 0x02) target.pitchCoarse = clamp(val, 0, 127);
            else if (offset === 0x03) target.pitchFine = clamp(val, 0, 127);
            else if (offset === 0x10) target.cutoff = clamp(val, 0, 127);
            else if (offset === 0x11) target.resonance = clamp(val, 0, 127);
            else if (offset === 0x12) target.filterEnvDepth = clamp(val, 0, 127);
            else if (offset === 0x20) target.attack = clamp(val, 0, 127);
            else if (offset === 0x21) target.decay = clamp(val, 0, 127);
            else if (offset === 0x22) target.sustain = clamp(val, 0, 127);
            else if (offset === 0x23) target.release = clamp(val, 0, 127);
            else if (offset === 0x24) target.level = clamp(val, 0, 127);
            else if (offset === 0x25) target.partialSwitch = val > 0;
          }
          return { synth: { ...state.synth, partials: nextPartials } };
        });
        return;
      }

      if (parsed.model !== 'keyboard') return;
      if (a0 !== 0x10 || a1 !== 0x00) return;

      // Organ & Drawbar block: 10 00 00 xx
      if (a2 === 0x00) {
        store.setState((state) => {
          const organ: OrganState = {
            ...state.organ,
            drawbars: [...state.organ.drawbars] as DrawbarTuple,
          };
          for (let i = 0; i < parsed.data.length; i++) {
            const offset = a3 + i;
            const val = parsed.data[i];
            if (offset >= 0 && offset <= 8) {
              organ.drawbars[offset] = clamp(val, 0, 8);
            } else if (offset === 0x09) {
              organ.percussionOn = val > 0;
            } else if (offset === 0x0a) {
              organ.percussionHarmonic = val > 0 ? 1 : 0;
            } else if (offset === 0x0b) {
              organ.percussionDecay = val > 0 ? 1 : 0;
            } else if (offset === 0x0c) {
              organ.percussionSoft = val > 0;
            } else if (offset === 0x0d) {
              organ.vibChorusOn = val > 0;
            } else if (offset === 0x0e) {
              organ.vibChorusType = clamp(val, 0, 5);
            } else if (offset === 0x0f) {
              organ.keyClick = clamp(val, 0, 15);
            } else if (offset === 0x10) {
              organ.leakage = clamp(val, 0, 15);
            } else if (offset === 0x11) {
              organ.organType = clamp(val, 0, 2);
            }
          }
          return { organ };
        });
      }

      // Rotary block: 10 00 01 xx
      if (a2 === 0x01) {
        store.setState((state) => {
          const organ: OrganState = { ...state.organ };
          for (let i = 0; i < parsed.data.length; i++) {
            const offset = a3 + i;
            const val = parsed.data[i];
            if (offset === 0x00) organ.rotarySpeed = val > 0 ? 1 : 0;
            else if (offset === 0x01) organ.rotaryBrake = val > 0;
            else if (offset === 0x02) organ.rotaryType = clamp(val, 0, 2);
          }
          return { organ };
        });
      }

      // Effects block: 10 00 02 xx
      if (a2 === 0x02) {
        store.setState((state) => {
          const effects: EffectsState = { ...state.effects };
          for (let i = 0; i < parsed.data.length; i++) {
            const offset = a3 + i;
            const val = parsed.data[i];
            if (offset === 0x00) effects.overdriveLevel = clamp(val, 0, 127);
            else if (offset === 0x01) effects.overdriveType = clamp(val, 0, 3);
            else if (offset === 0x02) effects.mfxSwitch = val > 0;
            else if (offset === 0x03) effects.mfxType = clamp(val, 0, 19);
            else if (offset === 0x04) effects.mfxDepth = clamp(val, 0, 127);
            else if (offset === 0x05) effects.delayLevel = clamp(val, 0, 127);
            else if (offset === 0x06) effects.reverbLevel = clamp(val, 0, 127);
            else if (offset === 0x07) effects.tone = clamp(val, 0, 127);
            else if (offset === 0x08) effects.compressor = clamp(val, 0, 127);
          }
          return { effects };
        });
      }
    }
  });

  return store;
}

// Singleton runtime instances
export const multiLayerRouter = new MultiLayerRouter(midiService, { enabled: true });
export const tapTempoEngine = new TapTempoEngine();

export const studioStore = createStudioStore({
  midi: midiService,
  router: multiLayerRouter,
  tapTempo: tapTempoEngine,
  persist: true,
});

function useStudioStoreBase(): StudioState;
function useStudioStoreBase<T>(selector: (state: StudioState) => T): T;
function useStudioStoreBase<T>(selector?: (state: StudioState) => T) {
  return useStore(studioStore, selector as (state: StudioState) => T);
}

export const useStudioStore = Object.assign(useStudioStoreBase, {
  getState: studioStore.getState,
  setState: studioStore.setState,
  subscribe: studioStore.subscribe,
  getInitialState: studioStore.getInitialState,
});

export type {
  DrawbarTuple,
  EffectsState,
  OrganState,
  PresetType,
  SetlistItem,
  StudioBackupV1,
  StudioPreset,
  StudioSettings,
  SynthPartialState,
  SynthState,
};
