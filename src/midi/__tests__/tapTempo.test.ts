import { describe, it, expect, vi } from 'vitest';
import { TapTempoEngine } from '../tapTempo';

describe('TapTempoEngine', () => {
  it('calculates rolling average BPM from taps and clamps to 40–240 BPM', () => {
    const engine = new TapTempoEngine();
    expect(engine.getBpm()).toBe(120);

    // 500ms intervals -> 120 BPM
    expect(engine.tap(1000)).toBe(120);
    expect(engine.tap(1500)).toBe(120);

    // 600ms interval -> avg of [500, 600] = 550ms -> ~109 BPM
    expect(engine.tap(2100)).toBe(109);

    // Clamp to max 240 BPM (100ms interval -> 600 BPM raw -> clamped to 240)
    const fast = new TapTempoEngine();
    fast.tap(1000);
    expect(fast.tap(1100)).toBe(240);

    // Clamp to min 40 BPM (2000ms interval -> 30 BPM raw -> clamped to 40)
    const slow = new TapTempoEngine();
    slow.tap(1000);
    expect(slow.tap(3000)).toBe(40);
  });

  it('resets tap history when gap exceeds 2500ms', () => {
    const engine = new TapTempoEngine();

    // Establish 150 BPM (400ms intervals)
    engine.tap(1000);
    expect(engine.tap(1400)).toBe(150);

    // Gap > 2500ms resets history, keeps previous BPM until next tap
    expect(engine.tap(5000)).toBe(150);

    // Next tap 600ms later computes fresh 100 BPM (unaffected by earlier 400ms taps)
    expect(engine.tap(5600)).toBe(100);
  });

  it('starts and stops MIDI Clock (0xF8 at 24 PPQN) and updates rate on setBpm', () => {
    vi.useFakeTimers();
    try {
      const engine = new TapTempoEngine();
      const sendByte = vi.fn();

      engine.setBpm(120); // 24 PPQN @ 120 BPM = 48 ticks/sec
      engine.startClock(sendByte);
      expect(engine.isClockRunning()).toBe(true);

      vi.advanceTimersByTime(1000);
      expect(sendByte).toHaveBeenCalledWith(0xf8);
      expect(sendByte.mock.calls.length).toBeGreaterThanOrEqual(47);
      expect(sendByte.mock.calls.length).toBeLessThanOrEqual(49);

      // Update BPM to 60 -> 24 ticks/sec
      sendByte.mockClear();
      engine.setBpm(60);
      vi.advanceTimersByTime(1000);
      expect(sendByte.mock.calls.length).toBeGreaterThanOrEqual(23);
      expect(sendByte.mock.calls.length).toBeLessThanOrEqual(25);

      // Stop clock -> no further ticks
      sendByte.mockClear();
      engine.stopClock();
      expect(engine.isClockRunning()).toBe(false);
      vi.advanceTimersByTime(1000);
      expect(sendByte).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});
