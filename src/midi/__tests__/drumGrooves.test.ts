import { describe, it, expect } from 'vitest';
import {
  VR09_DRUM_CHANNEL,
  VR09_DRUM_GROOVES,
  VR09_DRUM_PADS,
  getGrooveStepHits,
} from '../drumGrooves';

describe('VR-09 Drum Grooves & Pads', () => {
  it('targets Roland VR-09 MIDI In Mode 2 Drum channel (Ch 11) with 8 pads', () => {
    expect(VR09_DRUM_CHANNEL).toBe(11);
    expect(VR09_DRUM_PADS).toHaveLength(8);
    expect(VR09_DRUM_PADS.map((p) => p.note)).toContain(36); // Kick
    expect(VR09_DRUM_PADS.map((p) => p.note)).toContain(38); // Snare
  });

  it('defines 16-step patterns and wraps step indices safely', () => {
    for (const groove of VR09_DRUM_GROOVES) {
      expect(groove.steps).toHaveLength(groove.stepsPerBar);
    }
    const downbeat = getGrooveStepHits('rock-8', 0);
    expect(downbeat.some((h) => h.note === 36)).toBe(true);
    expect(getGrooveStepHits('rock-8', 16)).toEqual(downbeat);
  });
});
