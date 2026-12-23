import { describe, it, expect, vi } from 'vitest';
import { MultiLayerRouter } from '../multiLayerRouter';
import type { LayerConfig, MidiOutputSink } from '../types';

function createMockSink(): MidiOutputSink & {
  events: Array<{ type: string; args: unknown[] }>;
} {
  const events: Array<{ type: string; args: unknown[] }> = [];
  return {
    events,
    sendNoteOn: vi.fn((ch: number, note: number, vel: number) => {
      events.push({ type: 'noteOn', args: [ch, note, vel] });
    }),
    sendNoteOff: vi.fn((ch: number, note: number, vel?: number) => {
      events.push({ type: 'noteOff', args: [ch, note, vel ?? 0] });
    }),
    sendCC: vi.fn((ch: number, cc: number, val: number) => {
      events.push({ type: 'cc', args: [ch, cc, val] });
    }),
    sendPitchBend: vi.fn((ch: number, val: number) => {
      events.push({ type: 'pitchBend', args: [ch, val] });
    }),
    sendProgramChange: vi.fn(),
    sendSysEx: vi.fn(),
  };
}

function makeLayer(overrides: Partial<LayerConfig> & { id: string; channel: number }): LayerConfig {
  return {
    name: overrides.id,
    enabled: true,
    muted: false,
    toneId: 'tone-1',
    volume: 100,
    pan: 64,
    lowNote: 0,
    highNote: 127,
    transpose: 0,
    velMin: 1,
    velMax: 127,
    voiceMode: 'poly',
    voiceCap: 8,
    priority: 'normal',
    latch: false,
    passSustain: true,
    passSwell: true,
    passPitchBend: true,
    passMod: true,
    ...overrides,
  };
}

function noteOnBytes(channel: number, note: number, velocity: number): Uint8Array {
  return new Uint8Array([0x90 | ((channel - 1) & 0x0f), note & 0x7f, velocity & 0x7f]);
}

function noteOffBytes(channel: number, note: number, velocity = 0): Uint8Array {
  return new Uint8Array([0x80 | ((channel - 1) & 0x0f), note & 0x7f, velocity & 0x7f]);
}

function ccBytes(channel: number, cc: number, value: number): Uint8Array {
  return new Uint8Array([0xb0 | ((channel - 1) & 0x0f), cc & 0x7f, value & 0x7f]);
}

function pitchBendBytes(channel: number, value14: number): Uint8Array {
  const lsb = value14 & 0x7f;
  const msb = (value14 >> 7) & 0x7f;
  return new Uint8Array([0xe0 | ((channel - 1) & 0x0f), lsb, msb]);
}

describe('MultiLayerRouter', () => {
  describe('1. Split key-range, velocity gate, per-layer transpose + global transpose across 4+ layers', () => {
    it('routes notes to matching layers with combined per-layer and global transpose', () => {
      const sink = createMockSink();
      const router = new MultiLayerRouter(sink, { primaryInputChannel: 4 });

      router.setLayers([
        makeLayer({ id: 'bass', channel: 1, lowNote: 24, highNote: 59, transpose: -12 }),
        makeLayer({ id: 'piano', channel: 4, lowNote: 48, highNote: 96, transpose: 0 }),
        makeLayer({ id: 'pad', channel: 5, lowNote: 48, highNote: 96, transpose: 12, velMin: 1, velMax: 100 }),
        makeLayer({ id: 'brass', channel: 6, lowNote: 60, highNote: 96, transpose: 0, velMin: 101, velMax: 127 }),
      ]);
      router.setGlobalTranspose(2);

      // Note 50, vel 80 -> matches bass (50 - 12 + 2 = 40), piano (50 + 0 + 2 = 52), pad (50 + 12 + 2 = 64); NOT brass (key & vel)
      router.handleIncomingMidi(noteOnBytes(4, 50, 80));

      expect(sink.sendNoteOn).toHaveBeenCalledTimes(3);
      expect(sink.sendNoteOn).toHaveBeenCalledWith(1, 40, 80);
      expect(sink.sendNoteOn).toHaveBeenCalledWith(4, 52, 80);
      expect(sink.sendNoteOn).toHaveBeenCalledWith(5, 64, 80);
      expect(router.getActiveVoiceCount()).toBe(3);
      expect(router.getLayerVoiceCounts()).toEqual({
        bass: 1,
        piano: 1,
        pad: 1,
        brass: 0,
      });

      // Note 64, vel 115 -> matches piano (66) and brass (66); NOT bass (out of range), NOT pad (vel > 100)
      router.handleIncomingMidi(noteOnBytes(4, 64, 115));

      expect(sink.sendNoteOn).toHaveBeenCalledWith(4, 66, 115);
      expect(sink.sendNoteOn).toHaveBeenCalledWith(6, 66, 115);
      expect(router.getActiveVoiceCount()).toBe(5);

      // Releasing note 50 sends exact Note Off for the 3 routed voices
      router.handleIncomingMidi(noteOffBytes(4, 50));
      expect(sink.sendNoteOff).toHaveBeenCalledWith(1, 40, 0);
      expect(sink.sendNoteOff).toHaveBeenCalledWith(4, 52, 0);
      expect(sink.sendNoteOff).toHaveBeenCalledWith(5, 64, 0);
      expect(router.getActiveVoiceCount()).toBe(2);
    });

    it('supports virtual keyboard note trigger and release', () => {
      const sink = createMockSink();
      const router = new MultiLayerRouter(sink);
      router.setLayers([makeLayer({ id: 'piano', channel: 4 })]);

      router.triggerVirtualNote(60, 100);
      expect(sink.sendNoteOn).toHaveBeenCalledWith(4, 60, 100);
      expect(router.getActiveVoiceCount()).toBe(1);

      router.releaseVirtualNote(60);
      expect(sink.sendNoteOff).toHaveBeenCalledWith(4, 60, 0);
      expect(router.getActiveVoiceCount()).toBe(0);
    });
  });

  describe('2. Stuck-note prevention on preset switch, mute, and transpose change', () => {
    it('sends exact Note Off for every sounding routed note when muting or switching presets while keys are held', () => {
      const sink = createMockSink();
      const router = new MultiLayerRouter(sink);

      const layerA = makeLayer({ id: 'piano', channel: 4, transpose: 0 });
      const layerB = makeLayer({ id: 'strings', channel: 5, transpose: 12 });
      router.setLayers([layerA, layerB]);

      router.handleIncomingMidi(noteOnBytes(4, 60, 100));
      router.handleIncomingMidi(noteOnBytes(4, 64, 100));
      expect(router.getActiveVoiceCount()).toBe(4);

      // Mute strings layer while keys are still held
      router.setLayers([layerA, { ...layerB, muted: true }]);
      expect(sink.sendNoteOff).toHaveBeenCalledWith(5, 72, 0);
      expect(sink.sendNoteOff).toHaveBeenCalledWith(5, 76, 0);
      expect(router.getActiveVoiceCount()).toBe(2);

      // Switch preset completely (replace layers) while keys are still held
      router.setLayers([makeLayer({ id: 'organ', channel: 2 })]);
      expect(sink.sendNoteOff).toHaveBeenCalledWith(4, 60, 0);
      expect(sink.sendNoteOff).toHaveBeenCalledWith(4, 64, 0);
      expect(router.getActiveVoiceCount()).toBe(0);
    });

    it('sends Note Off for sounding notes when layer transpose or global transpose changes mid-hold', () => {
      const sink = createMockSink();
      const router = new MultiLayerRouter(sink);

      const piano = makeLayer({ id: 'piano', channel: 4, transpose: 0 });
      router.setLayers([piano]);

      router.handleIncomingMidi(noteOnBytes(4, 60, 90));
      expect(router.getActiveVoiceCount()).toBe(1);

      // Layer transpose change
      router.setLayers([{ ...piano, transpose: 12 }]);
      expect(sink.sendNoteOff).toHaveBeenCalledWith(4, 60, 0);
      expect(router.getActiveVoiceCount()).toBe(0);

      // Play again with new transpose (60 + 12 = 72), then change global transpose
      router.handleIncomingMidi(noteOnBytes(4, 60, 90));
      expect(sink.sendNoteOn).toHaveBeenLastCalledWith(4, 72, 90);
      expect(router.getActiveVoiceCount()).toBe(1);

      router.setGlobalTranspose(-2);
      expect(sink.sendNoteOff).toHaveBeenCalledWith(4, 72, 0);
      expect(router.getActiveVoiceCount()).toBe(0);
    });

    it('sends CC 64 = 0 to channels losing active passSustain on layer mute, removal, or router disable while sustain is down', () => {
      const sink = createMockSink();
      const router = new MultiLayerRouter(sink);

      const piano = makeLayer({ id: 'piano', channel: 4, passSustain: true });
      const strings = makeLayer({ id: 'strings', channel: 5, passSustain: true });
      router.setLayers([piano, strings]);

      // Hold sustain pedal and play a note
      router.handleIncomingMidi(ccBytes(4, 64, 127));
      router.handleIncomingMidi(noteOnBytes(4, 60, 90));
      router.handleIncomingMidi(noteOffBytes(4, 60));

      // Mute strings -> channel 5 loses active passSustain, so CC 64 = 0 MUST be sent to ch 5 (not ch 4)
      (sink.sendCC as ReturnType<typeof vi.fn>).mockClear();
      router.setLayers([piano, { ...strings, muted: true }]);
      expect(sink.sendCC).toHaveBeenCalledWith(5, 64, 0);
      expect(sink.sendCC).not.toHaveBeenCalledWith(4, 64, 0);

      // Disable router while sustain is still down -> channel 4 must receive CC 64 = 0
      (sink.sendCC as ReturnType<typeof vi.fn>).mockClear();
      router.setEnabled(false);
      expect(sink.sendCC).toHaveBeenCalledWith(4, 64, 0);
      expect(router.getActiveVoiceCount()).toBe(0);
    });

    it('releases tracked voices and sends CC 64 = 0 when setPrimaryInputChannel changes mid-hold', () => {
      const sink = createMockSink();
      const router = new MultiLayerRouter(sink, { primaryInputChannel: 4 });
      const piano = makeLayer({ id: 'piano', channel: 4, passSustain: true });
      const pad = makeLayer({ id: 'pad', channel: 5, passSustain: true });
      router.setLayers([piano, pad]);

      // Hold sustain pedal and play C4 on ch 4
      router.handleIncomingMidi(ccBytes(4, 64, 127));
      router.handleIncomingMidi(noteOnBytes(4, 60, 100));
      expect(router.getActiveVoiceCount()).toBe(2);

      // Re-setting the same channel is a no-op
      (sink.sendNoteOff as ReturnType<typeof vi.fn>).mockClear();
      (sink.sendCC as ReturnType<typeof vi.fn>).mockClear();
      router.setPrimaryInputChannel(4);
      expect(sink.sendNoteOff).not.toHaveBeenCalled();
      expect(sink.sendCC).not.toHaveBeenCalled();
      expect(router.getActiveVoiceCount()).toBe(2);

      // Changing primary input channel mid-hold releases all voices and clears sustain on active channels
      router.setPrimaryInputChannel(1);
      expect(sink.sendNoteOff).toHaveBeenCalledWith(4, 60, 0);
      expect(sink.sendNoteOff).toHaveBeenCalledWith(5, 60, 0);
      expect(sink.sendCC).toHaveBeenCalledWith(4, 64, 0);
      expect(sink.sendCC).toHaveBeenCalledWith(5, 64, 0);
      expect(router.getActiveVoiceCount()).toBe(0);

      // Old channel 4 is now ignored; new channel 1 routes cleanly
      (sink.sendNoteOn as ReturnType<typeof vi.fn>).mockClear();
      router.handleIncomingMidi(noteOnBytes(4, 64, 90));
      expect(sink.sendNoteOn).not.toHaveBeenCalled();

      router.handleIncomingMidi(noteOnBytes(1, 64, 90));
      expect(sink.sendNoteOn).toHaveBeenCalledTimes(2);
      expect(router.getActiveVoiceCount()).toBe(2);
    });
  });

  describe('3. Same-Note Retrigger Dedup under Sustain (CC 64 = 127)', () => {
    it('emits Note Off before new Note On when retriggering a sustained note on the same layer/channel', () => {
      const sink = createMockSink();
      const router = new MultiLayerRouter(sink);
      router.setLayers([makeLayer({ id: 'piano', channel: 4, passSustain: true })]);

      // Press sustain pedal
      router.handleIncomingMidi(ccBytes(4, 64, 127));
      expect(sink.sendCC).toHaveBeenCalledWith(4, 64, 127);

      // Play and release C4 while sustain is down -> stays sounding as sustained
      router.handleIncomingMidi(noteOnBytes(4, 60, 90));
      router.handleIncomingMidi(noteOffBytes(4, 60));
      expect(sink.sendNoteOff).not.toHaveBeenCalled();
      expect(router.getActiveVoiceCount()).toBe(1);

      // Retrigger C4 while sustain is still down -> MUST emit Note Off before new Note On
      sink.events.length = 0;
      router.handleIncomingMidi(noteOnBytes(4, 60, 110));

      expect(sink.events).toEqual([
        { type: 'noteOff', args: [4, 60, 0] },
        { type: 'noteOn', args: [4, 60, 110] },
      ]);
      expect(router.getActiveVoiceCount()).toBe(1);

      // Release key then release sustain pedal -> Note Off emitted
      router.handleIncomingMidi(noteOffBytes(4, 60));
      expect(router.getActiveVoiceCount()).toBe(1);
      router.handleIncomingMidi(ccBytes(4, 64, 0));
      expect(sink.sendCC).toHaveBeenCalledWith(4, 64, 0);
      expect(router.getActiveVoiceCount()).toBe(0);
    });
  });

  describe('4. Gentle Polyphony Guard (Soft Ceiling)', () => {
    it('trims oldest sustained background voices first and never cuts held fingers or high-priority layers', () => {
      const sink = createMockSink();
      let clock = 1000;
      const router = new MultiLayerRouter(sink, {
        softCeiling: 4,
        now: () => (clock += 10),
      });

      router.setLayers([
        makeLayer({ id: 'lead', channel: 4, priority: 'high', passSustain: true }),
        makeLayer({ id: 'pad', channel: 5, priority: 'background', passSustain: true }),
      ]);

      // Sustain down
      router.handleIncomingMidi(ccBytes(4, 64, 127));

      // Play C4 and release -> 2 sustained voices (lead ch4:60, pad ch5:60)
      router.handleIncomingMidi(noteOnBytes(4, 60, 90));
      router.handleIncomingMidi(noteOffBytes(4, 60));

      // Play E4 and release -> 4 sustained voices total (at ceiling = 4)
      router.handleIncomingMidi(noteOnBytes(4, 64, 90));
      router.handleIncomingMidi(noteOffBytes(4, 64));
      expect(router.getActiveVoiceCount()).toBe(4);
      expect(sink.sendNoteOff).not.toHaveBeenCalled();

      // Play G4 and HOLD -> adds lead ch4:67 and pad ch5:67 (total 6 -> must trim 2)
      // Oldest sustained background voices are pad ch5:60 and pad ch5:64.
      // High-priority lead sustained voices (ch4:60, ch4:64) MUST NOT be cut!
      router.handleIncomingMidi(noteOnBytes(4, 67, 90));

      expect(sink.sendNoteOff).toHaveBeenCalledTimes(2);
      expect(sink.sendNoteOff).toHaveBeenNthCalledWith(1, 5, 60, 0);
      expect(sink.sendNoteOff).toHaveBeenNthCalledWith(2, 5, 64, 0);
      expect(router.getActiveVoiceCount()).toBe(4);

      // Now play B4 and HOLD -> adds 2 more (ch4:71, ch5:71).
      // Remaining voices: lead ch4:60 (high, sustained), lead ch4:64 (high, sustained),
      // lead ch4:67 (high, held), pad ch5:67 (bg, held), lead ch4:71 (high, held), pad ch5:71 (bg, held).
      // NONE are trimmable (either high priority or heldByKey === true)!
      router.handleIncomingMidi(noteOnBytes(4, 71, 90));
      expect(sink.sendNoteOff).toHaveBeenCalledTimes(2); // unchanged — never cuts held fingers or high priority
      expect(router.getActiveVoiceCount()).toBe(6);
    });

    it('can be disabled when softCeiling is set to null', () => {
      const sink = createMockSink();
      const router = new MultiLayerRouter(sink, { softCeiling: null });
      router.setLayers([
        makeLayer({ id: 'pad', channel: 5, priority: 'background', passSustain: true }),
      ]);

      router.handleIncomingMidi(ccBytes(4, 64, 127));
      for (let n = 48; n < 56; n++) {
        router.handleIncomingMidi(noteOnBytes(4, n, 80));
        router.handleIncomingMidi(noteOffBytes(4, n));
      }
      expect(sink.sendNoteOff).not.toHaveBeenCalled();
      expect(router.getActiveVoiceCount()).toBe(8);
    });
  });

  describe('5. Voice Modes: lowest, highest, mono, and cap', () => {
    it('lowest mode sounds only the lowest held note and re-voices next lowest on release', () => {
      const sink = createMockSink();
      const router = new MultiLayerRouter(sink);
      router.setLayers([makeLayer({ id: 'bass', channel: 3, voiceMode: 'lowest' })]);

      // Hold E3 (52) -> sounds 52
      router.handleIncomingMidi(noteOnBytes(4, 52, 90));
      expect(sink.sendNoteOn).toHaveBeenLastCalledWith(3, 52, 90);
      expect(router.getActiveVoiceCount()).toBe(1);

      // Hold G3 (55) while E3 is held -> E3 is still lowest, no retrigger
      router.handleIncomingMidi(noteOnBytes(4, 55, 95));
      expect(sink.sendNoteOn).toHaveBeenCalledTimes(1);
      expect(router.getActiveVoiceCount()).toBe(1);

      // Hold C3 (48) -> C3 is new lowest: Note Off 52, Note On 48
      router.handleIncomingMidi(noteOnBytes(4, 48, 100));
      expect(sink.sendNoteOff).toHaveBeenCalledWith(3, 52, 0);
      expect(sink.sendNoteOn).toHaveBeenLastCalledWith(3, 48, 100);
      expect(router.getActiveVoiceCount()).toBe(1);

      // Release C3 (48) while E3 (52) and G3 (55) are still held -> Note Off 48, re-voice E3 (52)
      router.handleIncomingMidi(noteOffBytes(4, 48));
      expect(sink.sendNoteOff).toHaveBeenCalledWith(3, 48, 0);
      expect(sink.sendNoteOn).toHaveBeenLastCalledWith(3, 52, 90);
      expect(router.getActiveVoiceCount()).toBe(1);

      // Release G3 (55) -> E3 is still lowest, keep E3 sounding
      router.handleIncomingMidi(noteOffBytes(4, 55));
      expect(router.getActiveVoiceCount()).toBe(1);

      // Release E3 (52) -> all released
      router.handleIncomingMidi(noteOffBytes(4, 52));
      expect(sink.sendNoteOff).toHaveBeenLastCalledWith(3, 52, 0);
      expect(router.getActiveVoiceCount()).toBe(0);
    });

    it('highest mode sounds only the highest held note and re-voices next highest on release', () => {
      const sink = createMockSink();
      const router = new MultiLayerRouter(sink);
      router.setLayers([makeLayer({ id: 'lead', channel: 6, voiceMode: 'highest' })]);

      // Hold C4 (60) -> sounds 60
      router.handleIncomingMidi(noteOnBytes(4, 60, 85));
      expect(sink.sendNoteOn).toHaveBeenLastCalledWith(6, 60, 85);

      // Hold G4 (67) -> new highest: Note Off 60, Note On 67
      router.handleIncomingMidi(noteOnBytes(4, 67, 100));
      expect(sink.sendNoteOff).toHaveBeenCalledWith(6, 60, 0);
      expect(sink.sendNoteOn).toHaveBeenLastCalledWith(6, 67, 100);

      // Hold E4 (64) -> G4 still highest, no change
      router.handleIncomingMidi(noteOnBytes(4, 64, 92));
      expect(sink.sendNoteOn).toHaveBeenCalledTimes(2);

      // Release G4 (67) -> Note Off 67, re-voice E4 (64)
      router.handleIncomingMidi(noteOffBytes(4, 67));
      expect(sink.sendNoteOff).toHaveBeenCalledWith(6, 67, 0);
      expect(sink.sendNoteOn).toHaveBeenLastCalledWith(6, 64, 92);
      expect(router.getActiveVoiceCount()).toBe(1);
    });

    it('lowest/highest mode retriggers and restores heldByKey when re-pressing a sustained extreme note', () => {
      const sink = createMockSink();
      const router = new MultiLayerRouter(sink);
      router.setLayers([
        makeLayer({ id: 'bass', channel: 3, voiceMode: 'lowest', passSustain: true }),
      ]);

      // Press sustain pedal, play C3 (48), and release key -> sustained (!heldByKey)
      router.handleIncomingMidi(ccBytes(4, 64, 127));
      router.handleIncomingMidi(noteOnBytes(4, 48, 90));
      router.handleIncomingMidi(noteOffBytes(4, 48));
      expect(router.getActiveVoiceCount()).toBe(1);
      expect(router.getActiveVoices()[0].heldByKey).toBe(false);
      expect(router.getActiveVoices()[0].sustained).toBe(true);

      // Re-press C3 (48) while still sustained -> MUST emit Note Off then Note On and restore heldByKey = true
      sink.events.length = 0;
      router.handleIncomingMidi(noteOnBytes(4, 48, 110));
      expect(sink.events).toEqual([
        { type: 'noteOff', args: [3, 48, 0] },
        { type: 'noteOn', args: [3, 48, 110] },
      ]);
      expect(router.getActiveVoiceCount()).toBe(1);
      expect(router.getActiveVoices()[0].heldByKey).toBe(true);

      // Release sustain pedal while key is STILL held -> voice stays sounding because heldByKey is true
      router.handleIncomingMidi(ccBytes(4, 64, 0));
      expect(router.getActiveVoiceCount()).toBe(1);

      // Release key -> Note Off emitted cleanly
      router.handleIncomingMidi(noteOffBytes(4, 48));
      expect(sink.sendNoteOff).toHaveBeenLastCalledWith(3, 48, 0);
      expect(router.getActiveVoiceCount()).toBe(0);
    });

    it('mono mode uses last-note priority and cap mode steals oldest voice within that layer only', () => {
      const sink = createMockSink();
      const router = new MultiLayerRouter(sink);
      router.setLayers([
        makeLayer({ id: 'mono-lead', channel: 6, voiceMode: 'mono' }),
        makeLayer({ id: 'capped-pad', channel: 5, voiceMode: 'cap', voiceCap: 2 }),
      ]);

      router.handleIncomingMidi(noteOnBytes(4, 60, 90));
      router.handleIncomingMidi(noteOnBytes(4, 64, 90));
      // mono-lead should have released 60 when 64 arrived
      expect(sink.sendNoteOff).toHaveBeenCalledWith(6, 60, 0);
      expect(router.getLayerVoiceCounts()['mono-lead']).toBe(1);
      expect(router.getLayerVoiceCounts()['capped-pad']).toBe(2);

      // Third note steals oldest (60) from capped-pad
      router.handleIncomingMidi(noteOnBytes(4, 67, 90));
      expect(sink.sendNoteOff).toHaveBeenCalledWith(5, 60, 0);
      expect(router.getLayerVoiceCounts()['capped-pad']).toBe(2);
    });
  });

  describe('6. Latch / Hold behavior and PANIC', () => {
    it('freezes notes on latched layer until new chord, releaseLayerLatch, or panic', () => {
      const sink = createMockSink();
      const router = new MultiLayerRouter(sink);
      router.setLayers([
        makeLayer({ id: 'pad', channel: 5, latch: true }),
        makeLayer({ id: 'piano', channel: 4, latch: false }),
      ]);

      // Play C4 + E4 and release keys
      router.handleIncomingMidi(noteOnBytes(4, 60, 90));
      router.handleIncomingMidi(noteOnBytes(4, 64, 90));
      router.handleIncomingMidi(noteOffBytes(4, 60));
      router.handleIncomingMidi(noteOffBytes(4, 64));

      // Piano released, pad remains latched
      expect(sink.sendNoteOff).toHaveBeenCalledWith(4, 60, 0);
      expect(sink.sendNoteOff).toHaveBeenCalledWith(4, 64, 0);
      expect(router.getLayerVoiceCounts()).toEqual({ pad: 2, piano: 0 });

      // Pressing a new key after releasing all keys replaces the latched chord on pad
      router.handleIncomingMidi(noteOnBytes(4, 67, 90));
      expect(sink.sendNoteOff).toHaveBeenCalledWith(5, 60, 0);
      expect(sink.sendNoteOff).toHaveBeenCalledWith(5, 64, 0);
      router.handleIncomingMidi(noteOffBytes(4, 67));
      expect(router.getLayerVoiceCounts()).toEqual({ pad: 1, piano: 0 });

      // Explicit releaseLayerLatch clears the latched note
      router.releaseLayerLatch('pad');
      expect(sink.sendNoteOff).toHaveBeenCalledWith(5, 67, 0);
      expect(router.getActiveVoiceCount()).toBe(0);

      // Latch again and test panic()
      router.handleIncomingMidi(noteOnBytes(4, 62, 90));
      router.handleIncomingMidi(noteOffBytes(4, 62));
      expect(router.getLayerVoiceCounts().pad).toBe(1);

      router.panic();
      expect(sink.sendNoteOff).toHaveBeenCalledWith(5, 62, 0);
      expect(sink.sendCC).toHaveBeenCalledWith(5, 123, 0);
      expect(sink.sendCC).toHaveBeenCalledWith(5, 120, 0);
      expect(sink.sendCC).toHaveBeenCalledWith(5, 64, 0);
      expect(router.getActiveVoiceCount()).toBe(0);
    });
  });

  describe('7. Primary input channel filter & controller routing', () => {
    it('ignores MIDI messages on non-primary channels to prevent Dual-mode double-triggering', () => {
      const sink = createMockSink();
      const router = new MultiLayerRouter(sink, { primaryInputChannel: 4 });
      router.setLayers([makeLayer({ id: 'piano', channel: 4 })]);

      // VR-09 Dual mode sends on ch 4 and ch 5 simultaneously
      router.handleIncomingMidi(noteOnBytes(4, 60, 100));
      router.handleIncomingMidi(noteOnBytes(5, 60, 100));
      router.handleIncomingMidi(noteOnBytes(1, 60, 100));

      expect(sink.sendNoteOn).toHaveBeenCalledTimes(1);
      expect(router.getActiveVoiceCount()).toBe(1);
    });

    it('bypasses routing when disabled (e.g. VR-09 Registration mode)', () => {
      const sink = createMockSink();
      const router = new MultiLayerRouter(sink, { enabled: false });
      router.setLayers([makeLayer({ id: 'piano', channel: 4 })]);

      router.handleIncomingMidi(noteOnBytes(4, 60, 100));
      expect(sink.sendNoteOn).not.toHaveBeenCalled();
      expect(router.getActiveVoiceCount()).toBe(0);
    });

    it('routes Swell (CC 11), Mod (CC 1), and Pitch Bend only to layers with matching pass flags', () => {
      const sink = createMockSink();
      const router = new MultiLayerRouter(sink, { primaryInputChannel: 4 });
      router.setLayers([
        makeLayer({ id: 'organ', channel: 2, passSwell: true, passMod: false, passPitchBend: false }),
        makeLayer({ id: 'lead', channel: 6, passSwell: false, passMod: true, passPitchBend: true }),
      ]);

      router.handleIncomingMidi(ccBytes(4, 11, 105));
      expect(sink.sendCC).toHaveBeenCalledWith(2, 11, 105);
      expect(sink.sendCC).not.toHaveBeenCalledWith(6, 11, 105);

      router.sendMasterSwell(90);
      expect(sink.sendCC).toHaveBeenCalledWith(2, 11, 90);

      router.handleIncomingMidi(ccBytes(4, 1, 64));
      expect(sink.sendCC).toHaveBeenCalledWith(6, 1, 64);
      expect(sink.sendCC).not.toHaveBeenCalledWith(2, 1, 64);

      router.handleIncomingMidi(pitchBendBytes(4, 12000));
      expect(sink.sendPitchBend).toHaveBeenCalledWith(6, 12000);
      expect(sink.sendPitchBend).not.toHaveBeenCalledWith(2, 12000);
    });
  });
});
