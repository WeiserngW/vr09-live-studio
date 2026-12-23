import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MidiService } from '../../midi/midiService';
import { MultiLayerRouter } from '../../midi/multiLayerRouter';
import { TapTempoEngine } from '../../midi/tapTempo';
import { buildDT1, buildParamDT1, parseRolandSysEx, VR09_PARAMS } from '../../midi/rolandSysex';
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

    it('clears pending SysEx queue on recallPreset and disables router during base-reg settle window', () => {
      const { store, midi, router } = makeTestStore();
      const clearQueueSpy = vi.spyOn(midi, 'clearSysExQueue');
      const setEnabledSpy = vi.spyOn(router, 'setEnabled');

      const baseRegPreset: StudioPreset = {
        id: 'test-settle-guard',
        name: 'Settle Guard ML',
        type: 'multilayer',
        registrationBank: 1,
        registrationSlot: 4,
        layers: [
          {
            id: 'l-guard',
            name: 'Piano',
            enabled: true,
            muted: false,
            channel: 4,
            toneId: 'vr09-piano-concert',
            volume: 100,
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

      // Start with router enabled and a note held
      router.setEnabled(true);
      store.getState().triggerVirtualNote(60, 100);
      expect(store.getState().activeVoiceCount).toBeGreaterThan(0);

      setEnabledSpy.mockClear();
      clearQueueSpy.mockClear();

      store.getState().recallPreset(baseRegPreset.id);

      // Immediately clears queued SysEx and disables router (releasing held voices) before settle delay
      expect(clearQueueSpy).toHaveBeenCalledTimes(1);
      expect(setEnabledSpy).toHaveBeenCalledWith(false);
      expect(router.isEnabled()).toBe(false);
      expect(store.getState().activeVoiceCount).toBe(0);

      // After 80ms settle delay, router is re-enabled
      vi.advanceTimersByTime(80);
      expect(router.isEnabled()).toBe(true);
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

    it('exposes setLocalControl(on) to directly toggle CC 122 on controlChannel', () => {
      const { store, spies } = makeTestStore();
      store.getState().setLocalControl(true);
      expect(store.getState().localControlOn).toBe(true);
      expect(spies.sendLocalControl).toHaveBeenCalledWith(16, true);

      store.getState().setLocalControl(false);
      expect(store.getState().localControlOn).toBe(false);
      expect(spies.sendLocalControl).toHaveBeenCalledWith(16, false);
    });
  });

  describe('passive RX sync, MIDI clock realtime bypass & no-op guard', () => {
    it('passively syncs incoming CC 11 on primaryInputChannel to masterSwell without re-sending', () => {
      const { store, midi, router, spies } = makeTestStore();
      router.setEnabled(false); // isolate passive store sync from router CC routing
      spies.sendCC.mockClear();

      // CC 11 = 63 on Ch 4 (0xB3)
      midi.injectIncomingMessage(new Uint8Array([0xb3, 11, 63]));

      expect(store.getState().masterSwell).toBe(63);
      expect(spies.sendCC).not.toHaveBeenCalled();
    });

    it('passively syncs incoming CC 7 and CC 10 on active layer channel without re-sending', () => {
      const { store, midi, spies } = makeTestStore();
      const ml = store
        .getState()
        .presets.find((p) => p.type === 'multilayer' && p.registrationBank === undefined)!;
      store.getState().recallPreset(ml.id);
      spies.sendCC.mockClear();

      const target = store.getState().layers[0];
      const status = 0xb0 | (target.channel - 1);

      midi.injectIncomingMessage(new Uint8Array([status, 7, 55]));
      midi.injectIncomingMessage(new Uint8Array([status, 10, 90]));

      const updated = store.getState().layers.find((l) => l.id === target.id)!;
      expect(updated.volume).toBe(55);
      expect(updated.pan).toBe(90);
      expect(spies.sendCC).not.toHaveBeenCalled();
    });

    it('passively syncs incoming VA Synth DT1 SysEx to synth.partials without re-sending', () => {
      const { store, midi, spies } = makeTestStore();
      spies.sendSysEx.mockClear();

      // Partial 2 (index 1) Cutoff = 42
      const cutoffPacket = buildParamDT1(VR09_PARAMS.synth.partials[1].cutoff, 42);
      midi.injectIncomingMessage(cutoffPacket);

      expect(store.getState().synth.partials[1].cutoff).toBe(42);
      expect(spies.sendSysEx).not.toHaveBeenCalled();
    });

    it('sends MIDI Clock 0xF8 via sendRealtime bypassing the paced SysEx queue', () => {
      const { store, midi, spies } = makeTestStore();
      const sendRealtimeSpy = vi.spyOn(midi, 'sendRealtime');
      spies.sendSysEx.mockClear();

      store.getState().setBpm(120);
      store.getState().toggleMidiClock();
      expect(store.getState().midiClockRunning).toBe(true);

      // Advance 60ms (~2-3 clock ticks at 120 BPM = 20.83ms/tick)
      vi.advanceTimersByTime(60);

      expect(sendRealtimeSpy).toHaveBeenCalledWith(0xf8);
      expect(spies.sendSysEx).not.toHaveBeenCalled();

      store.getState().toggleMidiClock();
      expect(store.getState().midiClockRunning).toBe(false);
    });

    it('does not trigger spurious store updates on 0xFE Active Sensing when voice counts are unchanged', () => {
      const { store, midi } = makeTestStore();
      const listener = vi.fn();
      const unsub = store.subscribe(listener);

      // Inject Active Sensing (0xFE) messages — should not trigger voice-count setState
      // Note: midiLog listener still logs if enabled; check voice-count stability by disabling log or checking calls
      // Actually, let's verify activeVoiceCount and layerVoiceCounts references remain identical
      const prevLayerCountsRef = store.getState().layerVoiceCounts;
      midi.injectIncomingMessage(new Uint8Array([0xfe]));
      midi.injectIncomingMessage(new Uint8Array([0xfe]));

      expect(store.getState().layerVoiceCounts).toBe(prevLayerCountsRef);
      // Only midiLog updates happen (1 per message), NOT an extra setState per message for voice counts
      expect(listener).toHaveBeenCalledTimes(2);

      unsub();
    });

    it('skips clock entries in midiLog so 24 PPQN MIDI Clock does not churn store state', () => {
      const { store, midi } = makeTestStore();
      store.getState().clearMidiLog();
      const listener = vi.fn();
      const unsub = store.subscribe(listener);

      midi.sendRealtime(0xf8);
      midi.sendRealtime(0xfa);
      midi.sendRealtime(0xfc);
      midi.injectIncomingMessage(new Uint8Array([0xf8]));

      expect(store.getState().midiLog).toHaveLength(0);
      expect(listener).not.toHaveBeenCalled();
      unsub();
    });

    it('filters incoming VA Synth DT1 SysEx by activePart to prevent cross-part state corruption', () => {
      const { store, midi } = makeTestStore();
      // Default activePart is 'upper' (0x01)
      expect(store.getState().synth.activePart).toBe('upper');
      const initialCutoff = store.getState().synth.partials[0].cutoff;

      // Incoming Lower-part (0x02) Partial 1 Cutoff = 17 MUST be ignored while editing Upper
      const lowerCutoffPacket = buildDT1('synth', [0x19, 0x02, 0x20, 0x10], [17]);
      midi.injectIncomingMessage(lowerCutoffPacket);
      expect(store.getState().synth.partials[0].cutoff).toBe(initialCutoff);

      // Switch to Lower part -> Lower-part packet now applies, Upper-part packet is ignored
      store.getState().setSynthActivePart('lower');
      midi.injectIncomingMessage(lowerCutoffPacket);
      expect(store.getState().synth.partials[0].cutoff).toBe(17);

      const upperCutoffPacket = buildDT1('synth', [0x19, 0x01, 0x20, 0x10], [99]);
      midi.injectIncomingMessage(upperCutoffPacket);
      expect(store.getState().synth.partials[0].cutoff).toBe(17);
    });

    it('transmits DT1 SysEx for setEffectParam(tone/compressor) and setSynthLfo(lfoRate/lfoDepth)', () => {
      const { store, spies } = makeTestStore();
      spies.sendSysEx.mockClear();

      store.getState().setEffectParam('tone', 88);
      store.getState().setEffectParam('compressor', 55);
      expect(store.getState().effects.tone).toBe(88);
      expect(store.getState().effects.compressor).toBe(55);
      expect(spies.sendSysEx).toHaveBeenCalledTimes(2);

      const toneParsed = parseRolandSysEx(spies.sendSysEx.mock.calls[0][0])!;
      expect(toneParsed.model).toBe('keyboard');
      expect(toneParsed.address).toEqual([0x10, 0x00, 0x02, 0x07]);
      expect(toneParsed.data).toEqual([88]);

      const compParsed = parseRolandSysEx(spies.sendSysEx.mock.calls[1][0])!;
      expect(compParsed.model).toBe('keyboard');
      expect(compParsed.address).toEqual([0x10, 0x00, 0x02, 0x08]);
      expect(compParsed.data).toEqual([55]);

      spies.sendSysEx.mockClear();
      store.getState().setSynthActivePart('lower');
      store.getState().setSynthLfo({ lfoRate: 72, lfoDepth: 36 });
      expect(store.getState().synth.lfoRate).toBe(72);
      expect(store.getState().synth.lfoDepth).toBe(36);
      expect(spies.sendSysEx).toHaveBeenCalledTimes(2);

      const rateParsed = parseRolandSysEx(spies.sendSysEx.mock.calls[0][0])!;
      expect(rateParsed.model).toBe('synth');
      expect(rateParsed.address).toEqual([0x19, 0x02, 0x00, 0x10]);
      expect(rateParsed.data).toEqual([72]);

      const depthParsed = parseRolandSysEx(spies.sendSysEx.mock.calls[1][0])!;
      expect(depthParsed.model).toBe('synth');
      expect(depthParsed.address).toEqual([0x19, 0x02, 0x00, 0x11]);
      expect(depthParsed.data).toEqual([36]);
    });

    it('syncs activeVoiceCount when updateSettings changes primaryInputChannel mid-hold', () => {
      const { store, router } = makeTestStore();
      router.setEnabled(true);
      store.getState().triggerVirtualNote(60, 100);
      expect(store.getState().activeVoiceCount).toBeGreaterThan(0);

      store.getState().updateSettings({ primaryInputChannel: 2 });
      expect(store.getState().activeVoiceCount).toBe(0);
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
