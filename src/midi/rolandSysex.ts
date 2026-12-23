import type { ParsedSysEx, RolandModel, SysExParamDef } from './types';

export const ROLAND_MANUFACTURER_ID = 0x41;
export const DEFAULT_DEVICE_ID = 0x10;

export const COMMAND_RQ1 = 0x11;
export const COMMAND_DT1 = 0x12;

export const MODEL_IDS: Record<RolandModel, readonly number[]> = {
  keyboard: [0x62],
  synth: [0x00, 0x00, 0x71],
};

/**
 * Computes the standard Roland 7-bit checksum:
 * (128 - (sum(bytes) % 128)) % 128
 */
export function rolandChecksum(bytes: readonly number[]): number {
  let sum = 0;
  for (let i = 0; i < bytes.length; i++) {
    sum += bytes[i] & 0x7f;
  }
  return (128 - (sum % 128)) % 128;
}

function buildRolandPacket(
  model: RolandModel,
  commandByte: number,
  address: readonly number[],
  payload: readonly number[],
  deviceId: number = DEFAULT_DEVICE_ID,
): Uint8Array {
  const modelBytes = MODEL_IDS[model];
  const body = [...address.map((b) => b & 0x7f), ...payload.map((b) => b & 0x7f)];
  const checksum = rolandChecksum(body);

  return new Uint8Array([
    0xf0,
    ROLAND_MANUFACTURER_ID,
    deviceId & 0x7f,
    ...modelBytes,
    commandByte,
    ...body,
    checksum,
    0xf7,
  ]);
}

/**
 * Builds a Roland Data Set 1 (DT1, 0x12) SysEx packet for the VR-09.
 */
export function buildDT1(
  model: RolandModel,
  address: readonly number[],
  data: readonly number[],
  deviceId: number = DEFAULT_DEVICE_ID,
): Uint8Array {
  return buildRolandPacket(model, COMMAND_DT1, address, data, deviceId);
}

/**
 * Builds a Roland Data Request 1 (RQ1, 0x11) SysEx packet for the VR-09.
 */
export function buildRQ1(
  model: RolandModel,
  address: readonly number[],
  size: readonly number[],
  deviceId: number = DEFAULT_DEVICE_ID,
): Uint8Array {
  return buildRolandPacket(model, COMMAND_RQ1, address, size, deviceId);
}

/**
 * Parses a Roland VR-09 DT1 or RQ1 SysEx message for either the Keyboard (0x62)
 * or VA Synth (0x00 0x00 0x71) model IDs.
 */
export function parseRolandSysEx(msg: Uint8Array): ParsedSysEx | null {
  if (msg.length < 11) return null;
  if (msg[0] !== 0xf0 || msg[msg.length - 1] !== 0xf7) return null;
  if (msg[1] !== ROLAND_MANUFACTURER_ID) return null;

  const deviceId = msg[2];
  let model: RolandModel;
  let cmdIndex: number;

  if (msg[3] === 0x62) {
    model = 'keyboard';
    cmdIndex = 4;
  } else if (
    msg.length >= 13 &&
    msg[3] === 0x00 &&
    msg[4] === 0x00 &&
    msg[5] === 0x71
  ) {
    model = 'synth';
    cmdIndex = 6;
  } else {
    return null;
  }

  const cmdByte = msg[cmdIndex];
  let command: 'DT1' | 'RQ1';
  if (cmdByte === COMMAND_DT1) {
    command = 'DT1';
  } else if (cmdByte === COMMAND_RQ1) {
    command = 'RQ1';
  } else {
    return null;
  }

  const addrStart = cmdIndex + 1;
  const addrEnd = addrStart + 4;
  const checksumIndex = msg.length - 2;

  if (addrEnd > checksumIndex) return null;

  const address = Array.from(msg.slice(addrStart, addrEnd));
  const data = Array.from(msg.slice(addrEnd, checksumIndex));
  const checksum = msg[checksumIndex];
  const expectedChecksum = rolandChecksum([...address, ...data]);

  return {
    model,
    deviceId,
    command,
    address,
    data,
    checksum,
    validChecksum: checksum === expectedChecksum,
  };
}

/**
 * Clamps value to the parameter's valid range and builds a DT1 SysEx packet.
 */
export function buildParamDT1(
  param: SysExParamDef,
  value: number,
  deviceId: number = DEFAULT_DEVICE_ID,
): Uint8Array {
  const clamped = Math.max(param.min, Math.min(param.max, Math.round(value)));
  return buildDT1(param.model, param.address, [clamped], deviceId);
}

const DRAWBAR_FOOTAGES = [
  "16'",
  "5-1/3'",
  "8'",
  "4'",
  "2-2/3'",
  "2'",
  "1-3/5'",
  "1-1/3'",
  "1'",
] as const;

function makePartialParams(partialIndex: 0 | 1 | 2) {
  const pNum = partialIndex + 1;
  const baseByte = (0x20 + partialIndex) as number;
  const p = (
    id: string,
    label: string,
    offset: number,
    min: number,
    max: number,
    defaultValue: number,
  ): SysExParamDef => ({
    id: `synth.p${pNum}.${id}`,
    label: `P${pNum} ${label}`,
    model: 'synth',
    address: [0x19, 0x01, baseByte, offset],
    min,
    max,
    defaultValue,
  });

  return {
    partialSwitch: p('switch', 'Enable', 0x25, 0, 1, partialIndex === 0 ? 1 : 0),
    wave: p('wave', 'Wave', 0x00, 0, 6, 0),
    waveVariation: p('waveVar', 'Wave Var', 0x01, 0, 2, 0),
    pitchCoarse: p('pitchCoarse', 'Pitch', 0x02, 0, 127, 64),
    pitchFine: p('pitchFine', 'Detune', 0x03, 0, 127, 64),
    cutoff: p('cutoff', 'Cutoff', 0x10, 0, 127, 100),
    resonance: p('resonance', 'Resonance', 0x11, 0, 127, 20),
    filterEnvDepth: p('filterEnvDepth', 'Filter Env', 0x12, 0, 127, 64),
    attack: p('attack', 'Attack', 0x20, 0, 127, 8),
    decay: p('decay', 'Decay', 0x21, 0, 127, 64),
    sustain: p('sustain', 'Sustain', 0x22, 0, 127, 100),
    release: p('release', 'Release', 0x23, 0, 127, 32),
    level: p('level', 'Level', 0x24, 0, 127, 100),
  };
}

/**
 * Roland VR-09 SysEx parameter address registry.
 * - Keyboard/Organ/Effects parameters use Model ID 0x62.
 * - VA Synth 3-Partial parameters use Model ID 0x00 0x00 0x71.
 */
export const VR09_PARAMS = {
  organ: {
    drawbars: DRAWBAR_FOOTAGES.map(
      (footage, idx): SysExParamDef => ({
        id: `organ.drawbar.${idx + 1}`,
        label: footage,
        model: 'keyboard',
        address: [0x10, 0x00, 0x00, idx],
        min: 0,
        max: 8,
        defaultValue: idx < 3 ? 8 : 0,
      }),
    ),
    percussionOn: {
      id: 'organ.percussionOn',
      label: 'Percussion',
      model: 'keyboard',
      address: [0x10, 0x00, 0x00, 0x09],
      min: 0,
      max: 1,
      defaultValue: 0,
    } satisfies SysExParamDef,
    percussionHarmonic: {
      id: 'organ.percussionHarmonic',
      label: 'Percussion 2nd/3rd',
      model: 'keyboard',
      address: [0x10, 0x00, 0x00, 0x0a],
      min: 0,
      max: 1,
      defaultValue: 0,
    } satisfies SysExParamDef,
    percussionDecay: {
      id: 'organ.percussionDecay',
      label: 'Percussion Slow/Fast',
      model: 'keyboard',
      address: [0x10, 0x00, 0x00, 0x0b],
      min: 0,
      max: 1,
      defaultValue: 1,
    } satisfies SysExParamDef,
    percussionSoft: {
      id: 'organ.percussionSoft',
      label: 'Percussion Soft',
      model: 'keyboard',
      address: [0x10, 0x00, 0x00, 0x0c],
      min: 0,
      max: 1,
      defaultValue: 0,
    } satisfies SysExParamDef,
    vibChorusOn: {
      id: 'organ.vibChorusOn',
      label: 'Vibrato/Chorus',
      model: 'keyboard',
      address: [0x10, 0x00, 0x00, 0x0d],
      min: 0,
      max: 1,
      defaultValue: 0,
    } satisfies SysExParamDef,
    vibChorusType: {
      id: 'organ.vibChorusType',
      label: 'Vib/Chorus Type',
      model: 'keyboard',
      address: [0x10, 0x00, 0x00, 0x0e],
      min: 0,
      max: 5,
      defaultValue: 5, // C3
    } satisfies SysExParamDef,
    keyClick: {
      id: 'organ.keyClick',
      label: 'Key Click',
      model: 'keyboard',
      address: [0x10, 0x00, 0x00, 0x0f],
      min: 0,
      max: 15,
      defaultValue: 6,
    } satisfies SysExParamDef,
    leakage: {
      id: 'organ.leakage',
      label: 'Leakage',
      model: 'keyboard',
      address: [0x10, 0x00, 0x00, 0x10],
      min: 0,
      max: 15,
      defaultValue: 4,
    } satisfies SysExParamDef,
    organType: {
      id: 'organ.type',
      label: 'Organ Type',
      model: 'keyboard',
      address: [0x10, 0x00, 0x00, 0x11],
      min: 0,
      max: 2,
      defaultValue: 0, // 0=Jazz, 1=Rock, 2=Transistor
    } satisfies SysExParamDef,
    rotarySpeed: {
      id: 'organ.rotarySpeed',
      label: 'Rotary Slow/Fast',
      model: 'keyboard',
      address: [0x10, 0x00, 0x01, 0x00],
      min: 0,
      max: 1,
      defaultValue: 0,
    } satisfies SysExParamDef,
    rotaryBrake: {
      id: 'organ.rotaryBrake',
      label: 'Rotary Brake',
      model: 'keyboard',
      address: [0x10, 0x00, 0x01, 0x01],
      min: 0,
      max: 1,
      defaultValue: 0,
    } satisfies SysExParamDef,
    rotaryType: {
      id: 'organ.rotaryType',
      label: 'Rotary Type',
      model: 'keyboard',
      address: [0x10, 0x00, 0x01, 0x02],
      min: 0,
      max: 2,
      defaultValue: 0,
    } satisfies SysExParamDef,
  },
  effects: {
    overdriveLevel: {
      id: 'fx.overdriveLevel',
      label: 'Overdrive',
      model: 'keyboard',
      address: [0x10, 0x00, 0x02, 0x00],
      min: 0,
      max: 127,
      defaultValue: 0,
    } satisfies SysExParamDef,
    overdriveType: {
      id: 'fx.overdriveType',
      label: 'Overdrive Type',
      model: 'keyboard',
      address: [0x10, 0x00, 0x02, 0x01],
      min: 0,
      max: 3,
      defaultValue: 0,
    } satisfies SysExParamDef,
    mfxSwitch: {
      id: 'fx.mfxSwitch',
      label: 'MFX On',
      model: 'keyboard',
      address: [0x10, 0x00, 0x02, 0x02],
      min: 0,
      max: 1,
      defaultValue: 0,
    } satisfies SysExParamDef,
    mfxType: {
      id: 'fx.mfxType',
      label: 'MFX Type',
      model: 'keyboard',
      address: [0x10, 0x00, 0x02, 0x03],
      min: 0,
      max: 19,
      defaultValue: 0,
    } satisfies SysExParamDef,
    mfxDepth: {
      id: 'fx.mfxDepth',
      label: 'MFX Depth',
      model: 'keyboard',
      address: [0x10, 0x00, 0x02, 0x04],
      min: 0,
      max: 127,
      defaultValue: 40,
    } satisfies SysExParamDef,
    delayLevel: {
      id: 'fx.delayLevel',
      label: 'Delay',
      model: 'keyboard',
      address: [0x10, 0x00, 0x02, 0x05],
      min: 0,
      max: 127,
      defaultValue: 0,
    } satisfies SysExParamDef,
    reverbLevel: {
      id: 'fx.reverbLevel',
      label: 'Reverb',
      model: 'keyboard',
      address: [0x10, 0x00, 0x02, 0x06],
      min: 0,
      max: 127,
      defaultValue: 24,
    } satisfies SysExParamDef,
    tone: {
      id: 'fx.tone',
      label: 'Tone',
      model: 'keyboard',
      address: [0x10, 0x00, 0x02, 0x07],
      min: 0,
      max: 127,
      defaultValue: 64,
    } satisfies SysExParamDef,
    compressor: {
      id: 'fx.compressor',
      label: 'Compressor',
      model: 'keyboard',
      address: [0x10, 0x00, 0x02, 0x08],
      min: 0,
      max: 127,
      defaultValue: 0,
    } satisfies SysExParamDef,
  },
  synth: {
    // VA Synth Common LFO parameters (Model 0x00 0x00 0x71, Upper=0x01 / Lower=0x02, Common block=0x00)
    lfoRate: {
      id: 'synth.lfoRate',
      label: 'LFO Rate',
      model: 'synth',
      address: [0x19, 0x01, 0x00, 0x10],
      min: 0,
      max: 127,
      defaultValue: 48,
    } satisfies SysExParamDef,
    lfoDepth: {
      id: 'synth.lfoDepth',
      label: 'LFO Depth',
      model: 'synth',
      address: [0x19, 0x01, 0x00, 0x11],
      min: 0,
      max: 127,
      defaultValue: 24,
    } satisfies SysExParamDef,
    partials: [
      makePartialParams(0),
      makePartialParams(1),
      makePartialParams(2),
    ] as const,
  },
} as const;
