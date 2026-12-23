import type {
  ToneCategory,
  ToneDefinition,
  ToneEngine,
  ToneSearchOptions,
} from './types';

/**
 * Original Roland VR-09 MIDI In Mode 2 channel assignments.
 * Ch 1: Piano Dual, Ch 2: Pedal, Ch 3: Lower, Ch 4: Upper, Ch 11: Drum,
 * Ch 5–10 / 12–15: GM2, Ch 16: Control Channel (default).
 */
export const VR09_CHANNEL_ROLES: Record<number, string> = {
  1: 'Piano Dual',
  2: 'Pedal',
  3: 'Lower',
  4: 'Upper',
  5: 'GM2 Part 5',
  6: 'GM2 Part 6',
  7: 'GM2 Part 7',
  8: 'GM2 Part 8',
  9: 'GM2 Part 9',
  10: 'GM2 Rhythm',
  11: 'VR-09 Drum',
  12: 'GM2 Part 12',
  13: 'GM2 Part 13',
  14: 'GM2 Part 14',
  15: 'GM2 Part 15',
  16: 'Control Ch',
};

const PANEL_TONES: ToneDefinition[] = [
  // Organ (Bank MSB 85, LSB 64)
  { id: 'vr09-organ-jazz', name: 'Jazz Organ', category: 'Organ', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 0, tags: ['b3', 'tonewheel', 'drawbar'] },
  { id: 'vr09-organ-rock', name: 'Rock Organ', category: 'Organ', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 1, tags: ['b3', 'overdrive', 'jon lord'] },
  { id: 'vr09-organ-full-drawbars', name: 'Full Drawbars', category: 'Organ', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 2, tags: ['888888888', 'b3'] },
  { id: 'vr09-organ-gospel', name: 'Gospel B3', category: 'Organ', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 3, tags: ['church', 'soul', 'c3'] },
  { id: 'vr09-organ-perc', name: 'Percussive B3', category: 'Organ', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 4, tags: ['jimmy', '3rd', 'jazz'] },
  { id: 'vr09-organ-transistor-f', name: 'Transistor Farfisa', category: 'Organ', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 5, tags: ['combo', '60s', 'vintage'] },
  { id: 'vr09-organ-transistor-v', name: 'Transistor Vox', category: 'Organ', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 6, tags: ['continental', '60s', 'combo'] },
  { id: 'vr09-organ-pipe-full', name: 'Pipe Organ Full', category: 'Organ', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 7, tags: ['cathedral', 'classical'] },
  { id: 'vr09-organ-pipe-chapel', name: 'Chapel Organ', category: 'Organ', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 8, tags: ['pipe', 'soft'] },

  // Piano (Bank MSB 85, LSB 64)
  { id: 'vr09-piano-concert', name: 'Concert Grand', category: 'Piano', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 10, tags: ['acoustic', 'grand', 'stereo'] },
  { id: 'vr09-piano-bright', name: 'Bright Grand', category: 'Piano', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 11, tags: ['pop', 'stage', 'grand'] },
  { id: 'vr09-piano-rock', name: 'Rock Piano', category: 'Piano', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 12, tags: ['punchy', 'live'] },
  { id: 'vr09-piano-mellow', name: 'Mellow Grand', category: 'Piano', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 13, tags: ['ballad', 'warm'] },
  { id: 'vr09-piano-upright', name: 'Upright Piano', category: 'Piano', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 14, tags: ['vintage', 'intimate'] },
  { id: 'vr09-piano-honky', name: 'Honky-Tonk Piano', category: 'Piano', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 15, tags: ['detuned', 'ragtime'] },
  { id: 'vr09-piano-strings', name: 'Grand + Strings', category: 'Piano', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 16, tags: ['layer', 'ballad'] },
  { id: 'vr09-piano-harpsi', name: 'Harpsichord', category: 'Piano', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 17, tags: ['baroque', 'classical'] },

  // E.Piano (Bank MSB 85, LSB 64)
  { id: 'vr09-ep-60s-tine', name: '60s Tine EP', category: 'E.Piano', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 20, tags: ['rhodes', 'vintage', 'tine'] },
  { id: 'vr09-ep-70s-suitcase', name: '70s Suitcase EP', category: 'E.Piano', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 21, tags: ['rhodes', 'tremolo', 'warm'] },
  { id: 'vr09-ep-wurly', name: 'Wurly Reed EP', category: 'E.Piano', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 22, tags: ['wurlitzer', 'reed', 'bark'] },
  { id: 'vr09-ep-fm-digital', name: 'FM Digital EP', category: 'E.Piano', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 23, tags: ['dx', '80s', 'bell'] },
  { id: 'vr09-ep-clav-d6', name: 'Clavinet D6', category: 'E.Piano', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 24, tags: ['funk', 'clav', 'wah'] },
  { id: 'vr09-ep-phaser', name: 'Phaser Tine EP', category: 'E.Piano', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 25, tags: ['rhodes', 'phaser'] },
  { id: 'vr09-ep-dyno', name: 'Dyno Bell EP', category: 'E.Piano', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 26, tags: ['bright', '80s'] },
  { id: 'vr09-ep-cp80', name: 'Electric Grand CP', category: 'E.Piano', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 27, tags: ['cp80', '80s'] },

  // Synth Lead (Bank MSB 85, LSB 64)
  { id: 'vr09-lead-saw', name: 'Saw Lead', category: 'Synth Lead', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 30, tags: ['va', 'analog', 'solo'] },
  { id: 'vr09-lead-square', name: 'Square Lead', category: 'Synth Lead', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 31, tags: ['va', 'hollow', 'retro'] },
  { id: 'vr09-lead-sync', name: 'Hard Sync Lead', category: 'Synth Lead', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 32, tags: ['rock', 'cutting'] },
  { id: 'vr09-lead-mini', name: 'Mini Porta Lead', category: 'Synth Lead', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 33, tags: ['moog', 'glide', 'mono'] },
  { id: 'vr09-lead-supersaw', name: 'SuperSaw Lead', category: 'Synth Lead', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 34, tags: ['jp8000', 'trance', 'edm'] },
  { id: 'vr09-lead-funky', name: 'Funky Filter Lead', category: 'Synth Lead', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 35, tags: ['funk', 'reso'] },
  { id: 'vr09-lead-dist', name: 'Distorted Lead', category: 'Synth Lead', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 36, tags: ['guitar', 'overdrive'] },
  { id: 'vr09-lead-5th', name: '5th Saw Lead', category: 'Synth Lead', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 37, tags: ['interval', 'prog'] },

  // Synth Pad (Bank MSB 85, LSB 64)
  { id: 'vr09-pad-warm', name: 'Warm Analog Pad', category: 'Synth Pad', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 40, tags: ['va', 'soft', 'worship'] },
  { id: 'vr09-pad-jp8', name: 'JP-8 Strings Pad', category: 'Synth Pad', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 41, tags: ['jupiter', '80s', 'lush'] },
  { id: 'vr09-pad-sweep', name: 'Filter Sweep Pad', category: 'Synth Pad', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 42, tags: ['evolving', 'motion'] },
  { id: 'vr09-pad-glass', name: 'Glass Shimmer Pad', category: 'Synth Pad', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 43, tags: ['bright', 'ambient'] },
  { id: 'vr09-pad-choir', name: 'Airy Choir Pad', category: 'Synth Pad', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 44, tags: ['vox', 'aah'] },
  { id: 'vr09-pad-poly', name: 'Juno Poly Synth', category: 'Synth Pad', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 45, tags: ['juno', 'chorus'] },
  { id: 'vr09-pad-atmos', name: 'Deep Atmos Pad', category: 'Synth Pad', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 46, tags: ['cinematic', 'dark'] },
  { id: 'vr09-pad-octave', name: 'Octave String Pad', category: 'Synth Pad', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 47, tags: ['wide', 'layer'] },

  // Strings (Bank MSB 85, LSB 64)
  { id: 'vr09-str-symphonic', name: 'Symphonic Strings', category: 'Strings', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 50, tags: ['orchestra', 'full'] },
  { id: 'vr09-str-ensemble', name: 'Ensemble Strings', category: 'Strings', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 51, tags: ['section', 'pop'] },
  { id: 'vr09-str-slow', name: 'Slow Lush Strings', category: 'Strings', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 52, tags: ['ballad', 'legato'] },
  { id: 'vr09-str-chamber', name: 'Chamber Strings', category: 'Strings', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 53, tags: ['intimate', 'classical'] },
  { id: 'vr09-str-pizz', name: 'Pizzicato Strings', category: 'Strings', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 54, tags: ['plucked', 'staccato'] },
  { id: 'vr09-str-violin', name: 'Solo Violin', category: 'Strings', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 55, tags: ['solo', 'expressive'] },
  { id: 'vr09-str-cello', name: 'Cello Section', category: 'Strings', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 56, tags: ['low', 'warm'] },
  { id: 'vr09-str-harp', name: 'Concert Harp', category: 'Strings', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 57, tags: ['arpeggio', 'orchestra'] },

  // Brass (Bank MSB 85, LSB 64)
  { id: 'vr09-brass-full', name: 'Full Brass Section', category: 'Brass', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 60, tags: ['horns', 'funk', 'soul'] },
  { id: 'vr09-brass-pop', name: 'Pop Brass Stabs', category: 'Brass', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 61, tags: ['punchy', 'fall'] },
  { id: 'vr09-brass-synth', name: 'Synth Brass', category: 'Brass', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 62, tags: ['80s', 'jump', 'analog'] },
  { id: 'vr09-brass-jp8', name: 'JP-8 Fat Brass', category: 'Brass', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 63, tags: ['jupiter', 'va'] },
  { id: 'vr09-brass-trumpet', name: 'Solo Trumpet', category: 'Brass', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 64, tags: ['jazz', 'solo'] },
  { id: 'vr09-brass-tenor-sax', name: 'Tenor Sax', category: 'Brass', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 65, tags: ['jazz', 'soul'] },
  { id: 'vr09-brass-trombone', name: 'Trombone Section', category: 'Brass', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 66, tags: ['big band', 'warm'] },
  { id: 'vr09-brass-french', name: 'French Horns', category: 'Brass', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 67, tags: ['cinematic', 'orchestra'] },

  // Bass (Bank MSB 85, LSB 64)
  { id: 'vr09-bass-acoustic', name: 'Acoustic Upright Bass', category: 'Bass', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 70, tags: ['jazz', 'walking', 'wood'] },
  { id: 'vr09-bass-fingered', name: 'Fingered Electric Bass', category: 'Bass', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 71, tags: ['jbass', 'pop', 'rock'] },
  { id: 'vr09-bass-slap', name: 'Slap Bass', category: 'Bass', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 72, tags: ['funk', 'thumb'] },
  { id: 'vr09-bass-picked', name: 'Picked Bass', category: 'Bass', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 73, tags: ['rock', 'punchy'] },
  { id: 'vr09-bass-fretless', name: 'Fretless Bass', category: 'Bass', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 74, tags: ['jaco', 'smooth'] },
  { id: 'vr09-bass-synth-sub', name: 'Synth Sub Bass', category: 'Bass', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 75, tags: ['sub', 'deep', 'va'] },
  { id: 'vr09-bass-moog', name: 'Analog Moog Bass', category: 'Bass', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 76, tags: ['fat', 'funk', 'va'] },
  { id: 'vr09-bass-organ-pedal', name: 'Organ Pedal Bass', category: 'Bass', engine: 'panel', bankMsb: 85, bankLsb: 64, program: 77, tags: ['b3', 'pedal', '16'] },
];

const DRUM_KITS: ToneDefinition[] = [
  { id: 'vr09-drum-standard', name: 'Standard Kit', category: 'Drum', engine: 'drum', bankMsb: 120, bankLsb: 0, program: 0, tags: ['acoustic', 'pop'] },
  { id: 'vr09-drum-room', name: 'Room Kit', category: 'Drum', engine: 'drum', bankMsb: 120, bankLsb: 0, program: 8, tags: ['ambience', 'live'] },
  { id: 'vr09-drum-power', name: 'Power Rock Kit', category: 'Drum', engine: 'drum', bankMsb: 120, bankLsb: 0, program: 16, tags: ['rock', 'punchy'] },
  { id: 'vr09-drum-electronic', name: 'Electronic Kit', category: 'Drum', engine: 'drum', bankMsb: 120, bankLsb: 0, program: 24, tags: ['edm', 'synth'] },
  { id: 'vr09-drum-tr808', name: 'TR-808 Kit', category: 'Drum', engine: 'drum', bankMsb: 120, bankLsb: 0, program: 25, tags: ['808', 'hiphop', 'roland'] },
  { id: 'vr09-drum-tr909', name: 'TR-909 Kit', category: 'Drum', engine: 'drum', bankMsb: 120, bankLsb: 0, program: 26, tags: ['909', 'house', 'roland'] },
  { id: 'vr09-drum-jazz', name: 'Jazz Kit', category: 'Drum', engine: 'drum', bankMsb: 120, bankLsb: 0, program: 32, tags: ['swing', 'acoustic'] },
  { id: 'vr09-drum-brush', name: 'Brush Kit', category: 'Drum', engine: 'drum', bankMsb: 120, bankLsb: 0, program: 40, tags: ['ballad', 'soft'] },
  { id: 'vr09-drum-orchestra', name: 'Orchestra Percussion', category: 'Drum', engine: 'drum', bankMsb: 120, bankLsb: 0, program: 48, tags: ['timpani', 'symphonic'] },
];

const GM2_NAMES: readonly string[] = [
  'Acoustic Grand Piano', 'Bright Acoustic Piano', 'Electric Grand Piano', 'Honky-Tonk Piano',
  'Electric Piano 1', 'Electric Piano 2', 'Harpsichord', 'Clavinet',
  'Celesta', 'Glockenspiel', 'Music Box', 'Vibraphone',
  'Marimba', 'Xylophone', 'Tubular Bells', 'Dulcimer',
  'Drawbar Organ', 'Percussive Organ', 'Rock Organ', 'Church Organ',
  'Reed Organ', 'Accordion', 'Harmonica', 'Tango Accordion',
  'Acoustic Guitar (Nylon)', 'Acoustic Guitar (Steel)', 'Electric Guitar (Jazz)', 'Electric Guitar (Clean)',
  'Electric Guitar (Muted)', 'Overdriven Guitar', 'Distortion Guitar', 'Guitar Harmonics',
  'Acoustic Bass', 'Electric Bass (Finger)', 'Electric Bass (Pick)', 'Fretless Bass',
  'Slap Bass 1', 'Slap Bass 2', 'Synth Bass 1', 'Synth Bass 2',
  'Violin', 'Viola', 'Cello', 'Contrabass',
  'Tremolo Strings', 'Pizzicato Strings', 'Orchestral Harp', 'Timpani',
  'String Ensemble 1', 'String Ensemble 2', 'Synth Strings 1', 'Synth Strings 2',
  'Choir Aahs', 'Voice Oohs', 'Synth Voice', 'Orchestra Hit',
  'Trumpet', 'Trombone', 'Tuba', 'Muted Trumpet',
  'French Horn', 'Brass Section', 'Synth Brass 1', 'Synth Brass 2',
  'Soprano Sax', 'Alto Sax', 'Tenor Sax', 'Baritone Sax',
  'Oboe', 'English Horn', 'Bassoon', 'Clarinet',
  'Piccolo', 'Flute', 'Recorder', 'Pan Flute',
  'Blown Bottle', 'Shakuhachi', 'Whistle', 'Ocarina',
  'Lead 1 (Square)', 'Lead 2 (Sawtooth)', 'Lead 3 (Calliope)', 'Lead 4 (Chiff)',
  'Lead 5 (Charang)', 'Lead 6 (Voice)', 'Lead 7 (Fifths)', 'Lead 8 (Bass + Lead)',
  'Pad 1 (New Age)', 'Pad 2 (Warm)', 'Pad 3 (Polysynth)', 'Pad 4 (Choir)',
  'Pad 5 (Bowed)', 'Pad 6 (Metallic)', 'Pad 7 (Halo)', 'Pad 8 (Sweep)',
  'FX 1 (Rain)', 'FX 2 (Soundtrack)', 'FX 3 (Crystal)', 'FX 4 (Atmosphere)',
  'FX 5 (Brightness)', 'FX 6 (Goblins)', 'FX 7 (Echoes)', 'FX 8 (Sci-Fi)',
  'Sitar', 'Banjo', 'Shamisen', 'Koto',
  'Kalimba', 'Bagpipe', 'Fiddle', 'Shanai',
  'Tinkle Bell', 'Agogo', 'Steel Drums', 'Woodblock',
  'Taiko Drum', 'Melodic Tom', 'Synth Drum', 'Reverse Cymbal',
  'Guitar Fret Noise', 'Breath Noise', 'Seashore', 'Bird Tweet',
  'Telephone Ring', 'Helicopter', 'Applause', 'Gunshot',
];

const GM2_TONES: ToneDefinition[] = GM2_NAMES.map((name, program) => ({
  id: `gm2-${String(program + 1).padStart(3, '0')}`,
  name,
  category: 'GM2',
  engine: 'gm2',
  bankMsb: 121,
  bankLsb: 0,
  program,
  tags: ['gm2', `pc${program + 1}`],
}));

export const VR09_TONES: ToneDefinition[] = [
  ...PANEL_TONES,
  ...DRUM_KITS,
  ...GM2_TONES,
];

export const TONE_CATEGORIES: readonly (ToneCategory | 'All')[] = [
  'All',
  'Organ',
  'Piano',
  'E.Piano',
  'Synth Lead',
  'Synth Pad',
  'Strings',
  'Brass',
  'Bass',
  'Drum',
  'GM2',
] as const;

const TONE_MAP = new Map<string, ToneDefinition>(
  VR09_TONES.map((tone) => [tone.id, tone]),
);

/**
 * Returns the native tone engine for a given 1-indexed MIDI channel under
 * Roland VR-09 MIDI In Mode 2.
 */
export function getChannelEngine(channel: number): ToneEngine {
  if (channel >= 1 && channel <= 4) return 'panel';
  if (channel === 11) return 'drum';
  return 'gm2';
}

/**
 * Returns tones compatible with the given 1-indexed MIDI channel on a VR-09
 * in MIDI In Mode 2. Pass `unlockAll = true` to bypass channel engine filtering.
 */
export function getCompatibleTonesForChannel(
  channel: number,
  unlockAll = false,
): ToneDefinition[] {
  if (unlockAll) return VR09_TONES;
  const engine = getChannelEngine(channel);
  return VR09_TONES.filter((tone) => tone.engine === engine);
}

/**
 * Searches the VR-09 tone catalog by channel compatibility, engine, category, and free-text query.
 */
export function searchTones(opts: ToneSearchOptions = {}): ToneDefinition[] {
  let pool =
    opts.channel !== undefined
      ? getCompatibleTonesForChannel(opts.channel, opts.unlockAll)
      : VR09_TONES;

  if (opts.engine) {
    pool = pool.filter((t) => t.engine === opts.engine);
  }

  if (opts.category && opts.category !== 'All') {
    pool = pool.filter((t) => t.category === opts.category);
  }

  const q = opts.query?.trim().toLowerCase();
  if (q) {
    pool = pool.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.id.toLowerCase().includes(q) ||
        (t.tags?.some((tag) => tag.toLowerCase().includes(q)) ?? false),
    );
  }

  return pool;
}

export function getToneById(id: string): ToneDefinition | undefined {
  return TONE_MAP.get(id);
}
