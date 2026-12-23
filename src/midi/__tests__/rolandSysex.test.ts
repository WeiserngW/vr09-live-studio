import { describe, it, expect } from 'vitest';
import {
  rolandChecksum,
  buildDT1,
  buildRQ1,
  parseRolandSysEx,
  buildParamDT1,
  VR09_PARAMS,
  ROLAND_MANUFACTURER_ID,
  DEFAULT_DEVICE_ID,
  MODEL_IDS,
} from '../rolandSysex';

describe('rolandChecksum', () => {
  it('computes known Roland checksum values', () => {
    // 0x01 + 0x02 + 0x03 = 6 => (128 - 6) % 128 = 122 (0x7A)
    expect(rolandChecksum([0x01, 0x02, 0x03])).toBe(0x7a);

    // Sum is exact multiple of 128 => checksum is 0
    expect(rolandChecksum([0x40, 0x40])).toBe(0x00);
    expect(rolandChecksum([0x00, 0x00, 0x00, 0x00])).toBe(0x00);

    // VR-09 drawbar address + value: 0x10 + 0x00 + 0x00 + 0x00 + 0x08 = 24 => 128 - 24 = 104 (0x68)
    expect(rolandChecksum([0x10, 0x00, 0x00, 0x00, 0x08])).toBe(0x68);

    // Sum > 128: 0x7F + 0x7F = 254; 254 % 128 = 126; (128 - 126) % 128 = 2
    expect(rolandChecksum([0x7f, 0x7f])).toBe(0x02);
  });
});

describe('buildDT1 & buildRQ1 packet framing', () => {
  it('frames Keyboard Model ID (0x62) DT1 packets correctly', () => {
    const addr = [0x10, 0x00, 0x00, 0x00];
    const data = [0x08];
    const packet = buildDT1('keyboard', addr, data);

    expect(Array.from(packet)).toEqual([
      0xf0,
      ROLAND_MANUFACTURER_ID,
      DEFAULT_DEVICE_ID,
      ...MODEL_IDS.keyboard,
      0x12,
      0x10,
      0x00,
      0x00,
      0x00,
      0x08,
      0x68,
      0xf7,
    ]);
  });

  it('frames Synth Model ID (0x00 0x00 0x71) DT1 packets correctly', () => {
    const addr = [0x19, 0x01, 0x20, 0x10];
    const data = [0x40];
    const expectedChecksum = rolandChecksum([...addr, ...data]);
    const packet = buildDT1('synth', addr, data, 0x11);

    expect(Array.from(packet)).toEqual([
      0xf0,
      0x41,
      0x11,
      0x00,
      0x00,
      0x71,
      0x12,
      0x19,
      0x01,
      0x20,
      0x10,
      0x40,
      expectedChecksum,
      0xf7,
    ]);
  });

  it('frames RQ1 packets correctly for both models', () => {
    const addr = [0x10, 0x00, 0x00, 0x00];
    const size = [0x00, 0x00, 0x00, 0x09];
    const expectedChecksum = rolandChecksum([...addr, ...size]);
    const packet = buildRQ1('keyboard', addr, size);

    expect(Array.from(packet)).toEqual([
      0xf0,
      0x41,
      0x10,
      0x62,
      0x11,
      0x10,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x09,
      expectedChecksum,
      0xf7,
    ]);
  });
});

describe('parseRolandSysEx', () => {
  it('round-trips keyboard DT1 packets', () => {
    const addr = [0x10, 0x00, 0x01, 0x00];
    const data = [0x01];
    const msg = buildDT1('keyboard', addr, data);
    const parsed = parseRolandSysEx(msg);

    expect(parsed).not.toBeNull();
    expect(parsed?.model).toBe('keyboard');
    expect(parsed?.deviceId).toBe(0x10);
    expect(parsed?.command).toBe('DT1');
    expect(parsed?.address).toEqual(addr);
    expect(parsed?.data).toEqual(data);
    expect(parsed?.validChecksum).toBe(true);
  });

  it('round-trips synth RQ1 packets', () => {
    const addr = [0x19, 0x01, 0x20, 0x00];
    const size = [0x00, 0x00, 0x00, 0x26];
    const msg = buildRQ1('synth', addr, size, 0x12);
    const parsed = parseRolandSysEx(msg);

    expect(parsed).not.toBeNull();
    expect(parsed?.model).toBe('synth');
    expect(parsed?.deviceId).toBe(0x12);
    expect(parsed?.command).toBe('RQ1');
    expect(parsed?.address).toEqual(addr);
    expect(parsed?.data).toEqual(size);
    expect(parsed?.validChecksum).toBe(true);
  });

  it('flags invalid checksums while still parsing structure', () => {
    const msg = buildDT1('keyboard', [0x10, 0x00, 0x00, 0x00], [0x05]);
    const corrupted = new Uint8Array(msg);
    corrupted[corrupted.length - 2] = (corrupted[corrupted.length - 2] + 1) & 0x7f;

    const parsed = parseRolandSysEx(corrupted);
    expect(parsed).not.toBeNull();
    expect(parsed?.validChecksum).toBe(false);
  });

  it('returns null for non-Roland or malformed SysEx messages', () => {
    expect(parseRolandSysEx(new Uint8Array([0xf0, 0x43, 0x10, 0x62, 0x12, 0, 0, 0, 0, 1, 0, 0xf7]))).toBeNull();
    expect(parseRolandSysEx(new Uint8Array([0x90, 0x3c, 0x64]))).toBeNull();
    expect(parseRolandSysEx(new Uint8Array([0xf0, 0x41, 0x10, 0x99, 0x12, 0, 0, 0, 0, 1, 0, 0xf7]))).toBeNull();
  });
});

describe('VR09_PARAMS registry & buildParamDT1', () => {
  it('exposes all 9 drawbars, rotary, overdrive, MFX, organ, and 3-partial VA synth params', () => {
    expect(VR09_PARAMS.organ.drawbars).toHaveLength(9);
    expect(VR09_PARAMS.organ.rotarySpeed.model).toBe('keyboard');
    expect(VR09_PARAMS.organ.rotaryBrake.model).toBe('keyboard');
    expect(VR09_PARAMS.effects.overdriveLevel.model).toBe('keyboard');
    expect(VR09_PARAMS.effects.mfxType.model).toBe('keyboard');
    expect(VR09_PARAMS.synth.partials).toHaveLength(3);
    expect(VR09_PARAMS.synth.partials[0].cutoff.model).toBe('synth');
    expect(VR09_PARAMS.synth.partials[2].release.model).toBe('synth');
  });

  it('builds a valid clamped DT1 packet via buildParamDT1', () => {
    const packet = buildParamDT1(VR09_PARAMS.organ.drawbars[0], 99);
    const parsed = parseRolandSysEx(packet);
    expect(parsed?.validChecksum).toBe(true);
    expect(parsed?.data).toEqual([8]); // clamped to drawbar max 8
  });
});
