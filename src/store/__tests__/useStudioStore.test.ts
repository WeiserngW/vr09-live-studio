import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MidiService } from '../../midi/midiService';
import { MultiLayerRouter } from '../../midi/multiLayerRouter';
import { TapTempoEngine } from '../../midi/tapTempo';
import { buildParamDT1, VR09_PARAMS } from '../../midi/rolandSysex';
import { getToneById } from '../../midi/vr09Tones';
import { createStudioStore, type StudioState } from '../useStudioStore';
import { DEFAULT_PRESETS, type StudioPreset } from '../defaultPresets';

function makeTestStore() {
  const midi = new MidiService({ sysexIntervalMs: 0 });
  const router = new MultiLayerRouter(midi, { enabled: false });
  const tapTempo = new TapTempoEngine();

  const sendCCSpy = vi.spyOn(midi, 'sendCC');
  const sendProgramChangeSpy = vi.spyOn(midi, 'sendProgramChange');
  const sendLocalControlSpy = vi.spyOn(midi, 'sendLocalControl');
  const sendSysExSpy = vi.spyOn(midi, 'sendSysEx');
  const sendPanicSpy = vi.spyOn(midi, 'sendPanicAllChannels');
  const routerPanicSpy = vi.spyOn(router, 'panic');
  const routerReleaseLatchSpy = vi.spyOn(router, 'releaseLayerLatch');

  const store = createStudioStore({
    midi,
    router,
    tapTempo,
    persist: false,
  });

  return {
    store,
    midi,
    router,
    tapTempo,
    spies: {
      sendCC: sendCCSpy,
      sendProgramChange: sendProgramChangeSpy,
      sendLocalControl: sendLocalControlSpy,
      sendSysEx: sendSysExSpy,
      sendPanic: sendPanicSpy,
      routerPanic: routerPanicSpy,
      routerReleaseLatch: routerReleaseLatchSpy,
    },
  };
}

describe('useStudioStore', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('starter presets', () => {
    it('ships 8 stage-ready presets with valid VR09_TONES references', () => {
      expect(DEFAULT_PRESETS.length).toBeGreaterThanOrEqual(8);
      const multilayerPresets = DEFAULT_PRESETS.filter((p) => p.type === 'multilayer');
      const regPresets = DEFAULT_PRESETS.filter((p) => p.type === 'registration');
      expect(multilayerPresets.length).toBeGreaterThanOrEqual(4);
      expect(regPresets.length).toBeGreaterThanOrEqual(4);

      for (const preset of multilayerPresets) {
        expect(preset.layers && preset.layers.length).toBeGreaterThan(0);
        for (const layer of preset.layers ?? []) {
          expect(getToneById(layer.toneId)).toBeDefined();
        }
      }
    });
  });

  describe('preset recall mode switching & Auto Local Control', () => {
    it('switches to Registration mode: disables router, sends Local Control ON, and recalls Bank/Slot on controlChannel', () => {
      const { store, router, spies } = makeTestStore();
      router.setEnabled(true);

      const regPreset = store
        .getState()
        .presets.find((p) => p.type === 'registration' && p.registrationBank === 1 && p.registrationSlot === 2);
      expect(regPreset).toBeDefined();

      store.getState().recallPreset(regPreset!.id);

      expect(store.getState().activePresetId).toBe(regPreset!.id);
      expect(store.getState().activeMode).toBe('registration');
      expect(router.isEnabled()).toBe(false);
      expect(spies.sendLocalControl).toHaveBeenCalledWith(16, true);
      expect(spies.sendCC).toHaveBeenCalledWith(16, 122, 127);
      // Bank 1, Slot 2 => program index (1-1)*4 + (2-1) = 1
      expect(spies.sendProgramChange).toHaveBeenCalledWith(16, 85, 0, 1);
    });

    it('switches to Multi-Layer mode (no base reg): enables router, sends Local Control OFF, and dispatches layer tones/CC7/CC10', () => {
      const { store, router, spies } = makeTestStore();
      const mlPreset = store
        .getState()
        .presets.find(
          (p) => p.type === 'multilayer' && p.registrationBank === undefined && (p.layers?.length ?? 0) >= 3,
        );
      expect(mlPreset).toBeDefined();

      store.getState().recallPreset(mlPreset!.id);

      expect(store.getState().activePresetId).toBe(mlPreset!.id);
      expect(store.getState().activeMode).toBe('multilayer');
      expect(router.isEnabled()).toBe(true);
      expect(spies.sendLocalControl).toHaveBeenCalledWith(16, false);
      expect(spies.sendCC).toHaveBeenCalledWith(16, 122, 0);

      for (const layer of mlPreset!.layers!) {
        const tone = getToneById(layer.toneId)!;
        expect(spies.sendProgramChange).toHaveBeenCalledWith(
          layer.channel,
          tone.bankMsb,
          tone.bankLsb,
          tone.program,
        );
        expect(spies.sendCC).toHaveBeenCalledWith(layer.channel, 7, layer.volume);
        expect(spies.sendCC).toHaveBeenCalledWith(layer.channel, 10, layer.pan);
      }
      expect(router.getLayers().length).toBe(mlPreset!.layers!.length);
    });

    it('does not send Local Control CC 122 when autoLocalControl is disabled', () => {
      const { store, spies } = makeTestStore();
      store.getState().updateSettings({ autoLocalControl: false });

      const regPreset = store.getState().presets.find((p) => p.type === 'registration')!;
      const mlPreset = store
        .getState()
        .presets.find((p) => p.type === 'multilayer' && p.registrationBank === undefined)!;

      store.getState().recallPreset(regPreset.id);
      store.getState().recallPreset(mlPreset.id);

      expect(spies.sendLocalControl).not.toHaveBeenCalled();
    });
  });

  describe('optional base Registration settle delay & race-guard', () => {
    it('delays multi-layer setup by 80ms after sending base Registration', () => {
      const { store, router, spies } = makeTestStore();
      const baseRegPreset: StudioPreset = {
        id: 'test-base-reg-ml',
        name: 'Base Reg MultiLayer',
        type: 'multilayer',
        registrationBank: 2,
        registrationSlot: 3, // program = (2-1)*4 + (3-1) = 6
        layers: [
          {
            id: 'l-piano',
            name: 'Piano',
            enabled: true,
            muted: false,
            channel: 4,
            toneId: 'vr09-piano-concert',
            volume: 112,
            pan: 64,
            lowNote: 21,
            highNote: 108,
            transpose: 0,
            velMin: 1,
            velMax: 127,
            voiceMode: 'poly',
            voiceCap: 8,
            priority: 'high',
            latch: false,
            passSustain: true,
            passSwell: false,
            passPitchBend: true,
            passMod: false,
          },
        ],
      };
      store.getState().savePreset(baseRegPreset);

      store.getState().recallPreset(baseRegPreset.id);

      // Immediately: base registration is sent, but layer tone/CC7 not yet dispatched
      expect(spies.sendProgramChange).toHaveBeenCalledWith(16, 85, 0, 6);
      expect(spies.sendCC).not.toHaveBeenCalledWith(4, 7, 112);

      // After 79ms: still settling
      vi.advanceTimersByTime(79);
      expect(spies.sendCC).not.toHaveBeenCalledWith(4, 7, 112);

      // At 80ms: multi-layer setup fires
      vi.advanceTimersByTime(1);
      expect(router.isEnabled()).toBe(true);
      expect(spies.sendLocalControl).toHaveBeenCalledWith(16, false);
      expect(spies.sendCC).toHaveBeenCalledWith(4, 7, 112);
    });

    it('cancels an in-flight base Registration recall when a newer preset is recalled before 80ms', () => {
      const { store, router, spies } = makeTestStore();
      const baseRegPreset: StudioPreset = {
        id: 'test-slow-ml',
        name: 'Slow MultiLayer',
        type: 'multilayer',
        registrationBank: 3,
        registrationSlot: 1,
        layers: [
          {
            id: 'l-slow',
            name: 'Slow Pad',
            enabled: true,
            muted: false,
            channel: 3,
            toneId: 'vr09-pad-warm',
            volume: 99,
            pan: 64,
            lowNote: 21,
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
      };
      store.getState().savePreset(baseRegPreset);
      const regPreset = store.getState().presets.find((p) => p.type === 'registration')!;

      // Start slow recall
      store.getState().recallPreset(baseRegPreset.id);
      vi.advanceTimersByTime(30);

      // Switch to registration preset before 80ms elapses
      store.getState().recallPreset(regPreset.id);

      // Advance past original 80ms timer
      vi.advanceTimersByTime(100);

      // The cancelled slow multilayer MUST NOT have overwritten registration mode or sent CC 7 = 99
      expect(store.getState().activePresetId).toBe(regPreset.id);
      expect(store.getState().activeMode).toBe('registration');
      expect(router.isEnabled()).toBe(false);
      expect(spies.sendCC).not.toHaveBeenCalledWith(3, 7, 99);
    });
  });

  describe('live faders, Master Swell, drawbars, passive RX & panic', () => {
    it('routes Master Swell CC 11 only to enabled, unmuted layers with passSwell: true', () => {
      const { store, spies } = makeTestStore();
      const worship = store
        .getState()
        .presets.find((p) => p.type === 'multilayer' && p.registrationBank === undefined)!;
      store.getState().recallPreset(worship.id);
      spies.sendCC.mockClear();

      store.getState().setMasterSwell(88);

      expect(store.getState().masterSwell).toBe(88);
      const layers = store.getState().layers;
      const swellChannels = new Set(
        layers.filter((l) => l.enabled && !l.muted && l.passSwell).map((l) => l.channel),
      );
      const nonSwellChannels = new Set(
        layers
          .filter((l) => !l.passSwell && !swellChannels.has(l.channel))
          .map((l) => l.channel),
      );

      expect(swellChannels.size).toBeGreaterThan(0);
      for (const ch of swellChannels) {
        expect(spies.sendCC).toHaveBeenCalledWith(ch, 11, 88);
      }
      for (const ch of nonSwellChannels) {
        expect(spies.sendCC).not.toHaveBeenCalledWith(ch, 11, 88);
      }
    });

    it('sends CC 7 immediately on setLayerVolume and CC 10 on setLayerPan', () => {
      const { store, spies } = makeTestStore();
      const ml = store
        .getState()
        .presets.find((p) => p.type === 'multilayer' && p.registrationBank === undefined)!;
      store.getState().recallPreset(ml.id);
      spies.sendCC.mockClear();

      const target = store.getState().layers[0];
      store.getState().setLayerVolume(target.id, 77);
      store.getState().setLayerPan(target.id, 32);

      expect(store.getState().layers[0].volume).toBe(77);
      expect(store.getState().layers[0].pan).toBe(32);
      expect(spies.sendCC).toHaveBeenCalledWith(target.channel, 7, 77);
      expect(spies.sendCC).toHaveBeenCalledWith(target.channel, 10, 32);
    });

    it('releases latched voices via router when toggling layer latch off', () => {
      const { store, spies } = makeTestStore();
      const ml = store
        .getState()
        .presets.find((p) => p.type === 'multilayer' && p.registrationBank === undefined)!;
      store.getState().recallPreset(ml.id);

      const target = store.getState().layers[0];
      // Ensure latch starts off -> turn on -> turn off
      if (!target.latch) {
        store.getState().toggleLayerLatch(target.id);
        expect(store.getState().layers[0].latch).toBe(true);
      }
      store.getState().toggleLayerLatch(target.id);
      expect(store.getState().layers[0].latch).toBe(false);
      expect(spies.routerReleaseLatch).toHaveBeenCalledWith(target.id);
    });

    it('sends Roland DT1 SysEx on setDrawbar and passively syncs incoming DT1 without re-sending', () => {
      const { store, midi, spies } = makeTestStore();

      store.getState().setDrawbar(0, 6);
      expect(store.getState().organ.drawbars[0]).toBe(6);
      expect(spies.sendSysEx).toHaveBeenCalledTimes(1);

      spies.sendSysEx.mockClear();

      // Simulate incoming hardware drawbar 3 (4' footage, index 3) = 7
      const incoming = buildParamDT1(VR09_PARAMS.organ.drawbars[3], 7);
      midi.injectIncomingMessage(incoming);

      expect(store.getState().organ.drawbars[3]).toBe(7);
      expect(spies.sendSysEx).not.toHaveBeenCalled();
    });

    it('triggers both router.panic() and midi.sendPanicAllChannels() on panic()', () => {
      const { store, spies } = makeTestStore();
      store.getState().panic();
      expect(spies.routerPanic).toHaveBeenCalledTimes(1);
      expect(spies.sendPanic).toHaveBeenCalledTimes(1);
    });
  });

  describe('setlist navigation', () => {
    it('advances and rewinds songs and auto-recalls linked preset', () => {
      const { store } = makeTestStore();
      const state: StudioState = store.getState();
      expect(state.setlist.length).toBeGreaterThanOrEqual(2);

      state.selectSetlistIndex(0);
      expect(store.getState().activeSetlistIndex).toBe(0);
      expect(store.getState().activePresetId).toBe(state.setlist[0].presetId);

      store.getState().nextSong();
      expect(store.getState().activeSetlistIndex).toBe(1);
      expect(store.getState().activePresetId).toBe(state.setlist[1].presetId);

      store.getState().prevSong();
      expect(store.getState().activeSetlistIndex).toBe(0);
      expect(store.getState().activePresetId).toBe(state.setlist[0].presetId);
    });
  });

  describe('JSON backup export / import', () => {
    it('round-trips presets, setlist, favoriteToneIds, and settings cleanly', () => {
      const { store } = makeTestStore();
      store.getState().toggleFavoriteTone('vr09-piano-concert');
      store.getState().updateSettings({ controlChannel: 15, stageContrast: true });
      store.getState().addSetlistItem({
        id: 'song-custom',
        title: 'Custom Opener',
        presetId: store.getState().presets[0].id,
        key: 'G',
        bpm: 124,
      });

      const exported = store.getState().exportBackupJson();
      const parsed = JSON.parse(exported);
      expect(parsed.version).toBe(1);
      expect(typeof parsed.exportedAt).toBe('string');

      // Import into a fresh store
      const { store: freshStore } = makeTestStore();
      const result = freshStore.getState().importBackupJson(exported);
      expect(result).toEqual({ ok: true });
      expect(freshStore.getState().favoriteToneIds).toContain('vr09-piano-concert');
      expect(freshStore.getState().settings.controlChannel).toBe(15);
      expect(freshStore.getState().settings.stageContrast).toBe(true);
      expect(freshStore.getState().setlist.some((s) => s.id === 'song-custom')).toBe(true);
    });

    it('rejects malformed JSON and invalid backup schemas without mutating state', () => {
      const { store } = makeTestStore();
      const beforePresets = store.getState().presets;

      expect(store.getState().importBackupJson('{not-valid-json').ok).toBe(false);
      expect(store.getState().importBackupJson(JSON.stringify({ version: 99 })).ok).toBe(false);
      expect(
        store.getState().importBackupJson(JSON.stringify({ version: 1, presets: 'nope' })).ok,
      ).toBe(false);

      expect(store.getState().presets).toEqual(beforePresets);
    });
  });
});
