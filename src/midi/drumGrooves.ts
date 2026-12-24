export interface DrumPadDef {
  id: string;
  label: string;
  shortLabel: string;
  note: number;
  defaultVelocity: number;
  accent: 'red' | 'amber' | 'neutral';
}

export interface DrumGrooveStepHit {
  note: number;
  velocity: number;
}

export interface DrumGroovePattern {
  id: string;
  name: string;
  stepsPerBar: number;
  /** 16th-note grid (length = stepsPerBar) */
  steps: ReadonlyArray<ReadonlyArray<DrumGrooveStepHit>>;
}

export const VR09_DRUM_CHANNEL = 11;

export const VR09_DRUM_PADS: readonly DrumPadDef[] = [
  { id: 'kick', label: 'Kick', shortLabel: 'BD', note: 36, defaultVelocity: 112, accent: 'red' },
  { id: 'snare', label: 'Snare', shortLabel: 'SD', note: 38, defaultVelocity: 108, accent: 'red' },
  { id: 'chh', label: 'Closed HH', shortLabel: 'CHH', note: 42, defaultVelocity: 90, accent: 'amber' },
  { id: 'ohh', label: 'Open HH', shortLabel: 'OHH', note: 46, defaultVelocity: 94, accent: 'amber' },
  { id: 'clap', label: 'Hand Clap', shortLabel: 'CLP', note: 39, defaultVelocity: 102, accent: 'neutral' },
  { id: 'crash', label: 'Crash', shortLabel: 'CRS', note: 49, defaultVelocity: 106, accent: 'amber' },
  { id: 'ride', label: 'Ride', shortLabel: 'RDE', note: 51, defaultVelocity: 92, accent: 'neutral' },
  { id: 'tom', label: 'Mid Tom', shortLabel: 'TOM', note: 45, defaultVelocity: 100, accent: 'neutral' },
];

const K = (v = 110): DrumGrooveStepHit => ({ note: 36, velocity: v });
const S = (v = 105): DrumGrooveStepHit => ({ note: 38, velocity: v });
const H = (v = 82): DrumGrooveStepHit => ({ note: 42, velocity: v });
const O = (v = 88): DrumGrooveStepHit => ({ note: 46, velocity: v });
const R = (v = 86): DrumGrooveStepHit => ({ note: 51, velocity: v });

export const VR09_DRUM_GROOVES: readonly DrumGroovePattern[] = [
  {
    id: 'rock-8',
    name: 'Rock 8-Beat',
    stepsPerBar: 16,
    steps: [
      [K(114), H(90)], [], [H(76)], [],
      [S(110), H(88)], [], [H(76)], [],
      [K(108), H(90)], [], [K(96), H(76)], [],
      [S(112), H(88)], [], [O(86)], [],
    ],
  },
  {
    id: 'worship-pop',
    name: 'Pop / Worship',
    stepsPerBar: 16,
    steps: [
      [K(112), H(84)], [], [H(70)], [K(86)],
      [S(102), H(82)], [], [H(70)], [],
      [K(106), H(84)], [], [H(72)], [K(90)],
      [S(106), H(82)], [], [H(72)], [],
    ],
  },
  {
    id: 'funk-16',
    name: 'Funk 16th',
    stepsPerBar: 16,
    steps: [
      [K(114), H(92)], [H(66)], [H(78)], [K(92), H(68)],
      [S(110), H(88)], [H(64)], [H(80)], [S(62), H(68)],
      [H(88)], [S(60), H(64)], [K(108), H(82)], [H(66)],
      [S(112), H(90)], [H(64)], [O(88)], [K(92)],
    ],
  },
  {
    id: 'jazz-ride',
    name: 'Jazz Ride',
    stepsPerBar: 16,
    steps: [
      [K(84), R(92)], [], [], [],
      [R(86), H(72)], [], [], [R(74)],
      [R(90)], [], [], [],
      [R(86), H(72)], [], [S(66)], [R(74)],
    ],
  },
];

export function getGrooveStepHits(
  patternId: string,
  stepIndex: number,
): readonly DrumGrooveStepHit[] {
  const pattern = VR09_DRUM_GROOVES.find((p) => p.id === patternId) ?? VR09_DRUM_GROOVES[0];
  const idx = ((stepIndex % pattern.stepsPerBar) + pattern.stepsPerBar) % pattern.stepsPerBar;
  return pattern.steps[idx] ?? [];
}
