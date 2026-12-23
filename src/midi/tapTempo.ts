export const MIN_BPM = 40;
export const MAX_BPM = 240;
export const DEFAULT_BPM = 120;
export const TAP_RESET_TIMEOUT_MS = 2500;
export const MAX_TAP_HISTORY = 8;
export const MIDI_CLOCK_BYTE = 0xf8;
export const MIDI_CLOCK_PPQN = 24;

export interface TapTempoOptions {
  initialBpm?: number;
  resetTimeoutMs?: number;
  maxHistory?: number;
}

function clampBpm(bpm: number): number {
  return Math.max(MIN_BPM, Math.min(MAX_BPM, Math.round(bpm)));
}

export class TapTempoEngine {
  private bpm: number;
  private readonly resetTimeoutMs: number;
  private readonly maxHistory: number;
  private tapTimestamps: number[] = [];

  private clockTimer: ReturnType<typeof setTimeout> | null = null;
  private clockSink: ((byte: number) => void) | null = null;
  private nextClockTickAt = 0;

  constructor(options: TapTempoOptions = {}) {
    this.bpm = clampBpm(options.initialBpm ?? DEFAULT_BPM);
    this.resetTimeoutMs = options.resetTimeoutMs ?? TAP_RESET_TIMEOUT_MS;
    this.maxHistory = Math.max(2, options.maxHistory ?? MAX_TAP_HISTORY);
  }

  getBpm(): number {
    return this.bpm;
  }

  isClockRunning(): boolean {
    return this.clockTimer !== null;
  }

  reset(): void {
    this.tapTimestamps = [];
  }

  tap(nowMs: number = Date.now()): number {
    if (this.tapTimestamps.length > 0) {
      const last = this.tapTimestamps[this.tapTimestamps.length - 1];
      if (nowMs - last > this.resetTimeoutMs || nowMs <= last) {
        this.tapTimestamps = [nowMs];
        return this.bpm;
      }
    }

    this.tapTimestamps.push(nowMs);
    if (this.tapTimestamps.length > this.maxHistory) {
      this.tapTimestamps.shift();
    }

    if (this.tapTimestamps.length >= 2) {
      const span =
        this.tapTimestamps[this.tapTimestamps.length - 1] - this.tapTimestamps[0];
      const intervals = this.tapTimestamps.length - 1;
      const avgIntervalMs = span / intervals;
      if (avgIntervalMs > 0) {
        this.setBpm(60000 / avgIntervalMs);
      }
    }

    return this.bpm;
  }

  setBpm(bpm: number): void {
    const clamped = clampBpm(bpm);
    const changed = clamped !== this.bpm;
    this.bpm = clamped;

    if (changed && this.clockTimer !== null && this.clockSink !== null) {
      this.scheduleClockInterval();
    }
  }

  startClock(sendRealtimeByte: (byte: number) => void): void {
    this.stopClock();
    this.clockSink = sendRealtimeByte;
    this.scheduleClockInterval();
  }

  stopClock(): void {
    if (this.clockTimer !== null) {
      clearTimeout(this.clockTimer);
      this.clockTimer = null;
    }
    this.clockSink = null;
    this.nextClockTickAt = 0;
  }

  private scheduleClockInterval(): void {
    if (this.clockTimer !== null) {
      clearTimeout(this.clockTimer);
      this.clockTimer = null;
    }
    const sink = this.clockSink;
    if (!sink) return;

    const intervalMs = 60000 / (this.bpm * MIDI_CLOCK_PPQN);
    this.nextClockTickAt = Date.now() + intervalMs;

    const tick = (): void => {
      if (!this.clockSink) return;
      const now = Date.now();
      const currentInterval = 60000 / (this.bpm * MIDI_CLOCK_PPQN);
      this.clockSink(MIDI_CLOCK_BYTE);
      this.nextClockTickAt += currentInterval;
      // Prevent runaway catch-up if event loop was paused
      if (this.nextClockTickAt < now - currentInterval * 4) {
        this.nextClockTickAt = now + currentInterval;
      }
      const delay = Math.max(1, Math.round(this.nextClockTickAt - now));
      this.clockTimer = setTimeout(tick, delay);
    };

    const initialDelay = Math.max(1, Math.round(intervalMs));
    this.clockTimer = setTimeout(tick, initialDelay);
  }
}
