import { describe, it, expect } from 'vitest';
import {
  VR09_TONES,
  getCompatibleTonesForChannel,
  searchTones,
  getToneById,
} from '../vr09Tones';

describe('VR09_TONES catalog', () => {
  it('contains panel tones, drum kits, and all 128 GM2 voices', () => {
    const panel = VR09_TONES.filter((t) => t.engine === 'panel');
    const drums = VR09_TONES.filter((t) => t.engine === 'drum');
    const gm2 = VR09_TONES.filter((t) => t.engine === 'gm2');

    expect(panel.length).toBeGreaterThanOrEqual(40);
    expect(drums.length).toBeGreaterThanOrEqual(5);
    expect(gm2).toHaveLength(128);

    // Every tone has a unique ID and valid MIDI values
    const ids = new Set(VR09_TONES.map((t) => t.id));
    expect(ids.size).toBe(VR09_TONES.length);
    for (const tone of VR09_TONES) {
      expect(tone.bankMsb).toBeGreaterThanOrEqual(0);
      expect(tone.bankMsb).toBeLessThanOrEqual(127);
      expect(tone.bankLsb).toBeGreaterThanOrEqual(0);
      expect(tone.bankLsb).toBeLessThanOrEqual(127);
      expect(tone.program).toBeGreaterThanOrEqual(0);
      expect(tone.program).toBeLessThanOrEqual(127);
    }
  });
});

describe('getCompatibleTonesForChannel (VR-09 MIDI In Mode 2)', () => {
  it('returns only GM2 tones on Ch 5 unless unlockAll is true', () => {
    const ch5 = getCompatibleTonesForChannel(5);
    expect(ch5.length).toBe(128);
    expect(ch5.every((t) => t.engine === 'gm2')).toBe(true);

    const ch5Unlocked = getCompatibleTonesForChannel(5, true);
    expect(ch5Unlocked.length).toBe(VR09_TONES.length);
  });

  it('returns VR-09 panel tones on Ch 1, 2, 3, and 4', () => {
    for (const ch of [1, 2, 3, 4]) {
      const tones = getCompatibleTonesForChannel(ch);
      expect(tones.length).toBeGreaterThan(0);
      expect(tones.every((t) => t.engine === 'panel')).toBe(true);
    }
  });

  it('returns Drum kits on Ch 11', () => {
    const ch11 = getCompatibleTonesForChannel(11);
    expect(ch11.length).toBeGreaterThan(0);
    expect(ch11.every((t) => t.engine === 'drum')).toBe(true);
  });
});

describe('searchTones & getToneById', () => {
  it('filters by query, category, and channel', () => {
    const organsOnUpper = searchTones({ channel: 4, category: 'Organ', query: 'jazz' });
    expect(organsOnUpper.length).toBeGreaterThan(0);
    expect(organsOnUpper.every((t) => t.category === 'Organ' && t.engine === 'panel')).toBe(true);

    // Searching Organ on Ch 5 without unlockAll yields 0 results (Ch 5 is GM2 only)
    const organsOnCh5 = searchTones({ channel: 5, category: 'Organ' });
    expect(organsOnCh5).toHaveLength(0);

    // With unlockAll, Ch 5 includes panel Organs
    const organsOnCh5Unlocked = searchTones({ channel: 5, category: 'Organ', unlockAll: true });
    expect(organsOnCh5Unlocked.length).toBeGreaterThan(0);
  });

  it('finds tones by ID', () => {
    const first = VR09_TONES[0];
    expect(getToneById(first.id)).toEqual(first);
    expect(getToneById('non-existent-tone')).toBeUndefined();
  });
});
