import { describe, it, expect, vi, afterEach } from 'vitest';
import { MidiService } from '../midiService';
import { buildDT1 } from '../rolandSysex';
import type { MidiLogEntry } from '../types';

afterEach(() => {
  vi.useRealTimers();
});

describe('MidiService', () => {
  it('falls back gracefully to Demo Mode when Web MIDI is unavailable', async () => {
    const svc = new MidiService();
    const status = await svc.init();
    expect(status).toBe('demo');
    expect(svc.isDemoMode()).toBe(true);
    expect(svc.getInputs()).toEqual([]);
    expect(svc.getOutputs()).toEqual([]);
  });

  it('sends Local Control (CC 122), Program Change (CC 0/32 + PC), and Panic across all 16 channels', () => {
    const svc = new MidiService();
    const logs: MidiLogEntry[] = [];
    const unsub = svc.onLog((entry) => logs.push(entry));

    svc.sendLocalControl(16, false);
    svc.sendLocalControl(16, true);
    expect(logs.map((l) => l.hex)).toEqual(['BF 7A 00', 'BF 7A 7F']);

    logs.length = 0;
    svc.sendProgramChange(4, 85, 64, 1);
    expect(logs.map((l) => l.hex)).toEqual(['B3 00 55', 'B3 20 40', 'C3 01']);

    logs.length = 0;
    svc.sendPanicAllChannels();
    expect(logs).toHaveLength(48);
    expect(logs[0].hex).toBe('B0 40 00'); // Ch 1 CC 64 = 0
    expect(logs[1].hex).toBe('B0 7B 00'); // Ch 1 CC 123 = 0
    expect(logs[2].hex).toBe('B0 78 00'); // Ch 1 CC 120 = 0
    expect(logs[47].hex).toBe('BF 78 00'); // Ch 16 CC 120 = 0

    unsub();
  });

  it('paces burst SysEx packets using sysexIntervalMs', () => {
    vi.useFakeTimers();
    const svc = new MidiService({ sysexIntervalMs: 10 });
    const logs: MidiLogEntry[] = [];
    svc.onLog((entry) => logs.push(entry));

    const p1 = buildDT1('keyboard', [0x10, 0x00, 0x00, 0x00], [8]);
    const p2 = buildDT1('keyboard', [0x10, 0x00, 0x00, 0x01], [6]);
    const p3 = buildDT1('keyboard', [0x10, 0x00, 0x00, 0x02], [4]);

    svc.sendSysEx(p1);
    svc.sendSysEx(p2);
    svc.sendSysEx(p3);

    // First packet sends immediately, two remain queued
    expect(logs).toHaveLength(1);
    expect(svc.getPendingSysExCount()).toBe(2);

    vi.advanceTimersByTime(10);
    expect(logs).toHaveLength(2);
    expect(svc.getPendingSysExCount()).toBe(1);

    vi.advanceTimersByTime(10);
    expect(logs).toHaveLength(3);
    expect(svc.getPendingSysExCount()).toBe(0);
  });

  it('dispatches RX messages and logs to listeners', () => {
    const svc = new MidiService();
    const rxLogs: MidiLogEntry[] = [];
    const rxRaw: Uint8Array[] = [];

    svc.onLog((entry) => {
      if (entry.direction === 'rx') rxLogs.push(entry);
    });
    svc.onMessage((data) => rxRaw.push(data));

    svc.injectIncomingMessage(new Uint8Array([0x90, 0x3c, 0x64]));
    expect(rxRaw).toHaveLength(1);
    expect(rxLogs).toHaveLength(1);
    expect(rxLogs[0].type).toBe('note');
    expect(rxLogs[0].channel).toBe(1);
    expect(rxLogs[0].hex).toBe('90 3C 64');
  });
});
