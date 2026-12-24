import type { LayerConfig, MidiOutputSink } from './types';

export const MAX_ROUTER_LAYERS = 8;
export const DEFAULT_PRIMARY_INPUT_CHANNEL = 4;
export const DEFAULT_SOFT_CEILING = 84;

export type ExpressionCurve = 'linear' | 'vr09-fix' | 'log' | 'exp';

/**
 * Remaps incoming MIDI CC 11 (Expression / Swell) 0..127 through the chosen response curve
 * and [min, max] floor/ceiling. `'vr09-fix'` compensates for the VR-09's cramped early-throw
 * expression pedal response so swells stay smooth across the full physical pedal range.
 */
export function remapExpressionValue(
  raw: number,
  curve: ExpressionCurve,
  min = 0,
  max = 127,
): number {
  const clampedRaw = clamp7(raw);
  const lo = clamp7(Math.min(min, max));
  const hi = clamp7(Math.max(min, max));
  const norm = clampedRaw / 127;

  let shaped: number;
  switch (curve) {
    case 'vr09-fix':
      shaped = Math.pow(norm, 1.85);
      break;
    case 'log':
      shaped = Math.sqrt(norm);
      break;
    case 'exp':
      shaped = Math.pow(norm, 2.4);
      break;
    case 'linear':
    default:
      shaped = norm;
      break;
  }

  return clamp7(lo + shaped * (hi - lo));
}

export interface ActiveVoice {
  layerId: string;
  channel: number;
  inputNote: number;
  outputNote: number;
  heldByKey: boolean;
  sustained: boolean;
  latched: boolean;
  startedAt: number;
}

export interface MultiLayerRouterOptions {
  /** 1-indexed primary MIDI input channel (default: 4 to prevent VR-09 Dual-mode double-trigger) */
  primaryInputChannel?: number;
  /** Whether routing is active (default: true; set false when in VR-09 Registration mode) */
  enabled?: boolean;
  /** Soft polyphony ceiling (default: 84; null disables polyphony guard) */
  softCeiling?: number | null;
  /** Optional clock provider for deterministic timestamps */
  now?: () => number;
}

interface HeldNoteEntry {
  inputNote: number;
  velocity: number;
}

function clamp7(value: number): number {
  return Math.max(0, Math.min(127, Math.round(value)));
}

function clampChannel(channel: number): number {
  return Math.max(1, Math.min(16, Math.round(channel)));
}

export class MultiLayerRouter {
  private readonly sink: MidiOutputSink;
  private readonly now: () => number;

  private layers: LayerConfig[] = [];
  private primaryInputChannel: number;
  private enabled: boolean;
  private globalTranspose = 0;
  private softCeiling: number | null;
  private expressionCurve: ExpressionCurve = 'linear';
  private expressionMin = 0;
  private expressionMax = 127;

  private voices: ActiveVoice[] = [];
  private layerHeldNotes = new Map<string, HeldNoteEntry[]>();
  private sustainDown = false;

  constructor(sink: MidiOutputSink, options: MultiLayerRouterOptions = {}) {
    this.sink = sink;
    this.now = options.now ?? (() => Date.now());
    this.primaryInputChannel = clampChannel(
      options.primaryInputChannel ?? DEFAULT_PRIMARY_INPUT_CHANNEL
    );
    this.enabled = options.enabled ?? true;
    this.softCeiling =
      options.softCeiling === undefined
        ? DEFAULT_SOFT_CEILING
        : options.softCeiling === null
          ? null
          : Math.max(1, Math.round(options.softCeiling));
  }

  getLayers(): LayerConfig[] {
    return this.layers.map((layer) => ({ ...layer }));
  }

  setLayers(nextLayers: LayerConfig[]): void {
    const prevById = new Map(this.layers.map((l) => [l.id, l]));
    const prevSustainChannels = this.sustainDown
      ? this.getActiveSustainChannels(this.layers)
      : null;
    const capped = nextLayers.slice(0, MAX_ROUTER_LAYERS).map((l) => ({ ...l }));
    const nextById = new Map(capped.map((l) => [l.id, l]));

    // Release any sounding voices affected by layer removal, disable/mute, or routing parameter changes
    const remaining: ActiveVoice[] = [];
    for (const voice of this.voices) {
      const prev = prevById.get(voice.layerId);
      const next = nextById.get(voice.layerId);

      const shouldRelease =
        !next ||
        !next.enabled ||
        next.muted ||
        (prev !== undefined &&
          (next.channel !== prev.channel ||
            next.transpose !== prev.transpose ||
            next.lowNote !== prev.lowNote ||
            next.highNote !== prev.highNote ||
            next.voiceMode !== prev.voiceMode)) ||
        (voice.latched && !next.latch) ||
        (voice.sustained && !voice.heldByKey && !next.passSustain);

      if (shouldRelease) {
        this.sink.sendNoteOff(voice.channel, voice.outputNote, 0);
      } else {
        remaining.push(voice);
      }
    }
    this.voices = remaining;

    // Clean up held-note tracking for removed, disabled, muted, or reconfigured layers
    for (const [layerId] of this.layerHeldNotes) {
      const prev = prevById.get(layerId);
      const next = nextById.get(layerId);
      if (
        !next ||
        !next.enabled ||
        next.muted ||
        (prev !== undefined &&
          (next.channel !== prev.channel ||
            next.transpose !== prev.transpose ||
            next.lowNote !== prev.lowNote ||
            next.highNote !== prev.highNote ||
            next.voiceMode !== prev.voiceMode))
      ) {
        this.layerHeldNotes.delete(layerId);
      }
    }

    this.layers = capped;

    // Release hardware sustain damper on any channel that no longer has an active passSustain layer
    if (prevSustainChannels) {
      const nextSustainChannels = this.getActiveSustainChannels(capped);
      for (const ch of prevSustainChannels) {
        if (!nextSustainChannels.has(ch)) {
          this.sink.sendCC(ch, 64, 0);
        }
      }
    }

    // Trim excess voices if a layer's voiceCap was reduced
    for (const layer of this.layers) {
      if (layer.voiceMode === 'cap') {
        const cap = Math.max(1, Math.round(layer.voiceCap));
        while (this.getLayerVoiceCount(layer.id) > cap) {
          const oldestIdx = this.voices.findIndex((v) => v.layerId === layer.id);
          if (oldestIdx === -1) break;
          const [stolen] = this.voices.splice(oldestIdx, 1);
          this.sink.sendNoteOff(stolen.channel, stolen.outputNote, 0);
        }
      }
    }

    this.enforceSoftCeiling();
  }

  getPrimaryInputChannel(): number {
    return this.primaryInputChannel;
  }

  setPrimaryInputChannel(channel: number): void {
    const next = clampChannel(channel);
    if (next === this.primaryInputChannel) return;

    this.releaseAllTrackedVoices();
    if (this.sustainDown) {
      for (const ch of this.getActiveSustainChannels(this.layers)) {
        this.sink.sendCC(ch, 64, 0);
      }
      this.sustainDown = false;
    }
    this.primaryInputChannel = next;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  setEnabled(enabled: boolean): void {
    if (this.enabled && !enabled) {
      this.releaseAllTrackedVoices();
      if (this.sustainDown) {
        for (const ch of this.getActiveSustainChannels(this.layers)) {
          this.sink.sendCC(ch, 64, 0);
        }
        this.sustainDown = false;
      }
    }
    this.enabled = enabled;
  }

  getGlobalTranspose(): number {
    return this.globalTranspose;
  }

  setGlobalTranspose(semitones: number): void {
    const next = Math.round(semitones);
    if (next === this.globalTranspose) return;

    // Release all sounding routed voices before changing transpose so no notes are orphaned
    this.releaseAllTrackedVoices();
    this.globalTranspose = next;
  }

  getSoftCeiling(): number | null {
    return this.softCeiling;
  }

  setSoftCeiling(limit: number | null): void {
    this.softCeiling = limit === null ? null : Math.max(1, Math.round(limit));
    this.enforceSoftCeiling();
  }

  setExpressionConfig(cfg: {
    curve?: ExpressionCurve;
    min?: number;
    max?: number;
  }): void {
    if (cfg.curve !== undefined) this.expressionCurve = cfg.curve;
    if (cfg.min !== undefined) this.expressionMin = clamp7(cfg.min);
    if (cfg.max !== undefined) this.expressionMax = clamp7(cfg.max);
  }

  handleIncomingMidi(data: Uint8Array): void {
    if (!this.enabled || data.length === 0) return;

    const status = data[0];
    if (status >= 0xf0) return; // Ignore SysEx / System Realtime

    const type = status & 0xf0;
    const channel = (status & 0x0f) + 1;

    // Primary input channel filter prevents VR-09 Dual-mode double-triggering
    if (channel !== this.primaryInputChannel) return;

    switch (type) {
      case 0x90: {
        const note = data[1] ?? 0;
        const velocity = data[2] ?? 0;
        if (velocity > 0) {
          this.handleNoteOn(note, velocity);
        } else {
          this.handleNoteOff(note);
        }
        break;
      }
      case 0x80: {
        const note = data[1] ?? 0;
        this.handleNoteOff(note);
        break;
      }
      case 0xb0: {
        const cc = data[1] ?? 0;
        const value = clamp7(data[2] ?? 0);
        this.handleControlChange(cc, value);
        break;
      }
      case 0xe0: {
        const lsb = (data[1] ?? 0) & 0x7f;
        const msb = (data[2] ?? 0) & 0x7f;
        const value14 = (msb << 7) | lsb;
        this.routePitchBend(value14);
        break;
      }
      default:
        break;
    }
  }

  triggerVirtualNote(note: number, velocity: number): void {
    if (!this.enabled) return;
    if (velocity <= 0) {
      this.handleNoteOff(note);
      return;
    }
    this.handleNoteOn(note, velocity);
  }

  releaseVirtualNote(note: number): void {
    if (!this.enabled) return;
    this.handleNoteOff(note);
  }

  sendMasterSwell(value: number): void {
    if (!this.enabled) return;
    const remapped = remapExpressionValue(
      value,
      this.expressionCurve,
      this.expressionMin,
      this.expressionMax,
    );
    this.routeCC(11, remapped, (layer) => layer.passSwell);
  }

  releaseLayerLatch(layerId: string): void {
    const remaining: ActiveVoice[] = [];
    for (const voice of this.voices) {
      if (voice.layerId === layerId && voice.latched) {
        this.sink.sendNoteOff(voice.channel, voice.outputNote, 0);
      } else {
        remaining.push(voice);
      }
    }
    this.voices = remaining;
  }

  panic(): void {
    const channels = new Set<number>();
    for (const layer of this.layers) {
      channels.add(clampChannel(layer.channel));
    }
    for (const voice of this.voices) {
      channels.add(voice.channel);
      this.sink.sendNoteOff(voice.channel, voice.outputNote, 0);
    }

    this.voices = [];
    this.layerHeldNotes.clear();
    this.sustainDown = false;

    for (const ch of channels) {
      this.sink.sendCC(ch, 64, 0); // Sustain Off
      this.sink.sendCC(ch, 123, 0); // All Notes Off
      this.sink.sendCC(ch, 120, 0); // All Sound Off
    }
  }

  getActiveVoiceCount(): number {
    return this.voices.length;
  }

  getLayerVoiceCounts(): Record<string, number> {
    const counts: Record<string, number> = {};
    for (const layer of this.layers) {
      counts[layer.id] = 0;
    }
    for (const voice of this.voices) {
      counts[voice.layerId] = (counts[voice.layerId] ?? 0) + 1;
    }
    return counts;
  }

  getActiveVoices(): readonly ActiveVoice[] {
    return this.voices;
  }

  private handleNoteOn(rawNote: number, rawVelocity: number): void {
    const inputNote = clamp7(rawNote);
    const velocity = Math.max(1, clamp7(rawVelocity));

    for (const layer of this.layers) {
      if (!layer.enabled || layer.muted) continue;
      if (inputNote < layer.lowNote || inputNote > layer.highNote) continue;
      if (velocity < layer.velMin || velocity > layer.velMax) continue;

      const outputNote = inputNote + layer.transpose + this.globalTranspose;
      if (outputNote < 0 || outputNote > 127) continue;

      const channel = clampChannel(layer.channel);
      const heldList = this.layerHeldNotes.get(layer.id) ?? [];
      const hadHeldBefore = heldList.length > 0;

      // Classic keyboard Hold/Latch: when transitioning 0 -> 1 held keys, release previously latched notes
      if (layer.latch && !hadHeldBefore) {
        this.releaseLayerLatch(layer.id);
      }

      // Record held input note for this layer
      const existingHeldIdx = heldList.findIndex((h) => h.inputNote === inputNote);
      if (existingHeldIdx >= 0) {
        heldList[existingHeldIdx] = { inputNote, velocity };
      } else {
        heldList.push({ inputNote, velocity });
      }
      this.layerHeldNotes.set(layer.id, heldList);

      switch (layer.voiceMode) {
        case 'lowest':
        case 'highest': {
          const extreme = this.pickExtremeHeld(heldList, layer.voiceMode);
          if (!extreme) break;

          const extremeOut = extreme.inputNote + layer.transpose + this.globalTranspose;
          if (extremeOut < 0 || extremeOut > 127) break;

          const currentVoice = this.voices.find((v) => v.layerId === layer.id);
          if (
            currentVoice &&
            currentVoice.heldByKey &&
            currentVoice.inputNote === extreme.inputNote &&
            currentVoice.outputNote === extremeOut &&
            currentVoice.channel === channel
          ) {
            // Current extreme note is still held as the extreme — do not retrigger
            break;
          }

          // Release previous sounding voice(s) on this layer and voice the new extreme
          this.releaseAllLayerVoices(layer.id);
          this.emitVoiceOn(layer.id, channel, extreme.inputNote, extremeOut, extreme.velocity);
          break;
        }

        case 'mono': {
          // Last-note priority: release existing voice(s) on this layer
          this.releaseAllLayerVoices(layer.id);
          this.emitVoiceOn(layer.id, channel, inputNote, outputNote, velocity);
          break;
        }

        case 'cap': {
          this.dedupSameNote(layer.id, channel, outputNote);
          const cap = Math.max(1, Math.round(layer.voiceCap));
          while (this.getLayerVoiceCount(layer.id) >= cap) {
            const oldestIdx = this.voices.findIndex((v) => v.layerId === layer.id);
            if (oldestIdx === -1) break;
            const [stolen] = this.voices.splice(oldestIdx, 1);
            this.sink.sendNoteOff(stolen.channel, stolen.outputNote, 0);
          }
          this.emitVoiceOn(layer.id, channel, inputNote, outputNote, velocity);
          break;
        }

        case 'poly':
        default: {
          this.dedupSameNote(layer.id, channel, outputNote);
          this.emitVoiceOn(layer.id, channel, inputNote, outputNote, velocity);
          break;
        }
      }

      this.enforceSoftCeiling();
    }
  }

  private handleNoteOff(rawNote: number): void {
    const inputNote = clamp7(rawNote);

    for (const layer of this.layers) {
      const heldList = this.layerHeldNotes.get(layer.id);
      if (heldList) {
        const nextHeld = heldList.filter((h) => h.inputNote !== inputNote);
        if (nextHeld.length === 0) {
          this.layerHeldNotes.delete(layer.id);
        } else {
          this.layerHeldNotes.set(layer.id, nextHeld);
        }
      }

      if (layer.voiceMode === 'lowest' || layer.voiceMode === 'highest') {
        const remainingHeld = this.layerHeldNotes.get(layer.id) ?? [];
        const voiceIdx = this.voices.findIndex(
          (v) => v.layerId === layer.id && v.inputNote === inputNote && v.heldByKey
        );

        if (voiceIdx !== -1) {
          if (remainingHeld.length > 0) {
            // Released the extreme note while other chord notes are still held: re-voice next extreme
            const [released] = this.voices.splice(voiceIdx, 1);
            this.sink.sendNoteOff(released.channel, released.outputNote, 0);

            const nextExtreme = this.pickExtremeHeld(remainingHeld, layer.voiceMode);
            if (nextExtreme) {
              const nextOut = nextExtreme.inputNote + layer.transpose + this.globalTranspose;
              if (nextOut >= 0 && nextOut <= 127) {
                const channel = clampChannel(layer.channel);
                this.dedupSameNote(layer.id, channel, nextOut);
                this.emitVoiceOn(
                  layer.id,
                  channel,
                  nextExtreme.inputNote,
                  nextOut,
                  nextExtreme.velocity
                );
                this.enforceSoftCeiling();
              }
            }
          } else {
            this.releaseOrHoldVoiceAtIndex(voiceIdx, layer);
          }
        }
        continue;
      }

      // poly, cap, mono
      for (let i = this.voices.length - 1; i >= 0; i--) {
        const voice = this.voices[i];
        if (voice.layerId === layer.id && voice.inputNote === inputNote && voice.heldByKey) {
          this.releaseOrHoldVoiceAtIndex(i, layer);
        }
      }
    }
  }

  private releaseOrHoldVoiceAtIndex(index: number, layer: LayerConfig): void {
    const voice = this.voices[index];
    if (layer.latch) {
      voice.heldByKey = false;
      voice.latched = true;
    } else if (this.sustainDown && layer.passSustain) {
      voice.heldByKey = false;
      voice.sustained = true;
    } else {
      this.voices.splice(index, 1);
      this.sink.sendNoteOff(voice.channel, voice.outputNote, 0);
    }
  }

  private handleControlChange(cc: number, value: number): void {
    if (cc === 64) {
      this.sustainDown = value >= 64;
      this.routeCC(64, value, (layer) => layer.passSustain);

      if (!this.sustainDown) {
        const remaining: ActiveVoice[] = [];
        for (const voice of this.voices) {
          if (!voice.heldByKey && voice.sustained && !voice.latched) {
            this.sink.sendNoteOff(voice.channel, voice.outputNote, 0);
          } else {
            remaining.push(voice);
          }
        }
        this.voices = remaining;
      }
      return;
    }

    if (cc === 11) {
      const remapped = remapExpressionValue(
        value,
        this.expressionCurve,
        this.expressionMin,
        this.expressionMax,
      );
      this.routeCC(11, remapped, (layer) => layer.passSwell);
      return;
    }

    if (cc === 1) {
      this.routeCC(1, value, (layer) => layer.passMod);
    }
  }

  private routeCC(
    cc: number,
    value: number,
    predicate: (layer: LayerConfig) => boolean
  ): void {
    const targetChannels = new Set<number>();
    for (const layer of this.layers) {
      if (!layer.enabled || layer.muted) continue;
      if (predicate(layer)) {
        targetChannels.add(clampChannel(layer.channel));
      }
    }
    for (const ch of targetChannels) {
      this.sink.sendCC(ch, cc, value);
    }
  }

  private routePitchBend(value14: number): void {
    const targetChannels = new Set<number>();
    for (const layer of this.layers) {
      if (!layer.enabled || layer.muted) continue;
      if (layer.passPitchBend) {
        targetChannels.add(clampChannel(layer.channel));
      }
    }
    for (const ch of targetChannels) {
      this.sink.sendPitchBend(ch, value14);
    }
  }

  private dedupSameNote(layerId: string, channel: number, outputNote: number): void {
    for (let i = this.voices.length - 1; i >= 0; i--) {
      const v = this.voices[i];
      if (v.layerId === layerId && v.channel === channel && v.outputNote === outputNote) {
        this.voices.splice(i, 1);
        this.sink.sendNoteOff(v.channel, v.outputNote, 0);
      }
    }
  }

  private emitVoiceOn(
    layerId: string,
    channel: number,
    inputNote: number,
    outputNote: number,
    velocity: number
  ): void {
    this.sink.sendNoteOn(channel, outputNote, velocity);
    this.voices.push({
      layerId,
      channel,
      inputNote,
      outputNote,
      heldByKey: true,
      sustained: false,
      latched: false,
      startedAt: this.now(),
    });
  }

  private releaseAllLayerVoices(layerId: string): void {
    const remaining: ActiveVoice[] = [];
    for (const voice of this.voices) {
      if (voice.layerId === layerId) {
        this.sink.sendNoteOff(voice.channel, voice.outputNote, 0);
      } else {
        remaining.push(voice);
      }
    }
    this.voices = remaining;
  }

  private releaseAllTrackedVoices(): void {
    for (const voice of this.voices) {
      this.sink.sendNoteOff(voice.channel, voice.outputNote, 0);
    }
    this.voices = [];
    this.layerHeldNotes.clear();
  }

  private getActiveSustainChannels(layers: LayerConfig[]): Set<number> {
    const channels = new Set<number>();
    for (const layer of layers) {
      if (layer.enabled && !layer.muted && layer.passSustain) {
        channels.add(clampChannel(layer.channel));
      }
    }
    return channels;
  }

  private getLayerVoiceCount(layerId: string): number {
    let count = 0;
    for (const v of this.voices) {
      if (v.layerId === layerId) count++;
    }
    return count;
  }

  private pickExtremeHeld(
    heldList: HeldNoteEntry[],
    mode: 'lowest' | 'highest'
  ): HeldNoteEntry | undefined {
    if (heldList.length === 0) return undefined;
    let best = heldList[0];
    for (let i = 1; i < heldList.length; i++) {
      const candidate = heldList[i];
      if (mode === 'lowest' ? candidate.inputNote < best.inputNote : candidate.inputNote > best.inputNote) {
        best = candidate;
      }
    }
    return best;
  }

  /**
   * Gentle Polyphony Guard:
   * Only trims sustained (key-released, non-latched) voices when total active voices
   * exceed `softCeiling`. Targets `'background'` priority layers first, then `'normal'`.
   * NEVER cuts voices where `heldByKey === true`, NEVER cuts latched voices,
   * and NEVER touches `'high'` priority layers.
   */
  private enforceSoftCeiling(): void {
    if (this.softCeiling === null || this.voices.length <= this.softCeiling) {
      return;
    }

    const priorityByLayerId = new Map(this.layers.map((l) => [l.id, l.priority]));

    while (this.voices.length > this.softCeiling) {
      let victimIdx = this.findOldestSustainedIndex(priorityByLayerId, 'background');
      if (victimIdx === -1) {
        victimIdx = this.findOldestSustainedIndex(priorityByLayerId, 'normal');
      }
      if (victimIdx === -1) {
        // No eligible sustained voices left (all remaining are held, latched, or high-priority)
        break;
      }
      const [victim] = this.voices.splice(victimIdx, 1);
      this.sink.sendNoteOff(victim.channel, victim.outputNote, 0);
    }
  }

  private findOldestSustainedIndex(
    priorityByLayerId: Map<string, LayerConfig['priority']>,
    targetPriority: 'background' | 'normal'
  ): number {
    let bestIdx = -1;
    let bestTime = Infinity;

    for (let i = 0; i < this.voices.length; i++) {
      const v = this.voices[i];
      if (v.heldByKey || !v.sustained || v.latched) continue;
      if (priorityByLayerId.get(v.layerId) !== targetPriority) continue;

      if (v.startedAt < bestTime) {
        bestTime = v.startedAt;
        bestIdx = i;
      }
    }

    return bestIdx;
  }
}
