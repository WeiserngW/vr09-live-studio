import type {
  MidiConnectionStatus,
  MidiLogDirection,
  MidiLogEntry,
  MidiLogType,
  MidiOutputSink,
  MidiPortInfo,
} from './types';

export type MidiMessageListener = (data: Uint8Array, timestamp: number) => void;
export type MidiLogListener = (entry: MidiLogEntry) => void;
export type MidiStatusListener = (status: MidiConnectionStatus) => void;

export interface MidiServiceOptions {
  /** Minimum delay in ms between outgoing SysEx packets (default: 10ms) */
  sysexIntervalMs?: number;
}

let logSeq = 0;

function clamp7(value: number): number {
  return Math.max(0, Math.min(127, Math.round(value))) & 0x7f;
}

function clampChannel(channel: number): number {
  return Math.max(1, Math.min(16, Math.round(channel)));
}

function toHex(bytes: Uint8Array | number[]): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).toUpperCase().padStart(2, '0'))
    .join(' ');
}

function classifyMessage(bytes: Uint8Array): {
  type: MidiLogType;
  channel?: number;
  summary: string;
} {
  if (bytes.length === 0) {
    return { type: 'other', summary: 'Empty MIDI' };
  }
  const status = bytes[0];
  if (status === 0xf0) {
    return { type: 'sysex', summary: `SysEx (${bytes.length}B)` };
  }
  if (status === 0xf8 || status === 0xfa || status === 0xfb || status === 0xfc) {
    const names: Record<number, string> = {
      0xf8: 'Clock',
      0xfa: 'Start',
      0xfb: 'Continue',
      0xfc: 'Stop',
    };
    return { type: 'clock', summary: names[status] ?? 'Clock' };
  }

  const high = status & 0xf0;
  const ch = (status & 0x0f) + 1;

  switch (high) {
    case 0x90: {
      const note = bytes[1] ?? 0;
      const vel = bytes[2] ?? 0;
      return {
        type: 'note',
        channel: ch,
        summary: vel > 0 ? `Note On #${note} v${vel}` : `Note Off #${note}`,
      };
    }
    case 0x80: {
      const note = bytes[1] ?? 0;
      return { type: 'note', channel: ch, summary: `Note Off #${note}` };
    }
    case 0xb0: {
      const cc = bytes[1] ?? 0;
      const val = bytes[2] ?? 0;
      return { type: 'cc', channel: ch, summary: `CC ${cc} = ${val}` };
    }
    case 0xc0: {
      const pc = bytes[1] ?? 0;
      return { type: 'pc', channel: ch, summary: `Program Change #${pc}` };
    }
    case 0xe0: {
      const lsb = bytes[1] ?? 0;
      const msb = bytes[2] ?? 0;
      const val = (msb << 7) | lsb;
      return { type: 'other', channel: ch, summary: `Pitch Bend ${val}` };
    }
    default:
      return { type: 'other', summary: `Status 0x${status.toString(16).toUpperCase()}` };
  }
}

export class MidiService implements MidiOutputSink {
  private access: MIDIAccess | null = null;
  private selectedInput: MIDIInput | null = null;
  private selectedOutput: MIDIOutput | null = null;
  private demoMode = true;
  private status: MidiConnectionStatus = 'demo';

  private sysexQueue: Uint8Array[] = [];
  private sysexTimer: ReturnType<typeof setTimeout> | null = null;
  private sysexIntervalMs: number;

  private messageListeners = new Set<MidiMessageListener>();
  private logListeners = new Set<MidiLogListener>();
  private statusListeners = new Set<MidiStatusListener>();
  private portListeners = new Set<() => void>();

  constructor(options: MidiServiceOptions = {}) {
    this.sysexIntervalMs = options.sysexIntervalMs ?? 10;
  }

  /**
   * Initializes Web MIDI API with `sysex: true`. Falls back gracefully to Demo Mode
   * when Web MIDI is unsupported, denied, or no VR-09 hardware is connected.
   */
  async init(): Promise<MidiConnectionStatus> {
    if (typeof navigator === 'undefined' || typeof navigator.requestMIDIAccess !== 'function') {
      this.demoMode = true;
      this.setStatus('demo');
      return this.status;
    }

    try {
      try {
        this.access = await navigator.requestMIDIAccess({ sysex: true });
      } catch {
        // Retry without SysEx (some mobile WebViews allow standard MIDI even when SysEx is blocked)
        this.access = await navigator.requestMIDIAccess({ sysex: false });
      }
      this.access.onstatechange = () => {
        this.handleStateChange();
      };

      this.autoSelectVR09Ports();
      this.notifyPortListeners();

      if (this.selectedOutput) {
        this.demoMode = false;
        this.setStatus('connected');
      } else {
        this.demoMode = true;
        this.setStatus('demo');
      }
      return this.status;
    } catch {
      this.demoMode = true;
      this.setStatus('demo');
      return this.status;
    }
  }

  private handleStateChange(): void {
    if (this.selectedInput) {
      const stillPresent = this.access?.inputs.get(this.selectedInput.id);
      if (!stillPresent || this.selectedInput.state === 'disconnected') {
        this.selectedInput.onmidimessage = null;
        this.selectedInput = null;
      }
    }

    if (this.selectedOutput) {
      const stillPresent = this.access?.outputs.get(this.selectedOutput.id);
      if (!stillPresent || this.selectedOutput.state === 'disconnected') {
        this.selectedOutput = null;
      }
    }

    // Hot-plug auto-connect: if a VR-09 or MIDI port was plugged in after page load
    if (!this.selectedInput || !this.selectedOutput) {
      this.autoSelectVR09Ports();
    }

    if (this.demoMode) {
      this.setStatus('demo');
    } else if (this.selectedOutput) {
      this.setStatus('connected');
    } else {
      this.setStatus('disconnected');
    }

    this.notifyPortListeners();
  }

  private autoSelectVR09Ports(): void {
    if (!this.access) return;

    const inputs = Array.from(this.access.inputs.values()).filter(
      (p) => p.state !== 'disconnected',
    );
    const outputs = Array.from(this.access.outputs.values()).filter(
      (p) => p.state !== 'disconnected',
    );

    const preferredIn =
      inputs.find((p) => /vr-?09|roland/i.test(p.name ?? '')) ?? inputs[0] ?? null;
    const preferredOut =
      outputs.find((p) => /vr-?09|roland/i.test(p.name ?? '')) ?? outputs[0] ?? null;

    if (preferredIn) this.selectInput(preferredIn.id);
    if (preferredOut) this.selectOutput(preferredOut.id);
  }

  getStatus(): MidiConnectionStatus {
    return this.status;
  }

  isDemoMode(): boolean {
    return this.demoMode;
  }

  setDemoMode(enabled: boolean): void {
    this.demoMode = enabled;
    if (enabled) {
      this.setStatus('demo');
    } else if (this.selectedOutput) {
      this.setStatus('connected');
    } else {
      this.setStatus('disconnected');
    }
  }

  getInputs(): MidiPortInfo[] {
    if (!this.access) return [];
    return Array.from(this.access.inputs.values()).map((p) => ({
      id: p.id,
      name: p.name ?? 'Unknown Input',
      manufacturer: p.manufacturer ?? '',
      state: p.state,
    }));
  }

  getOutputs(): MidiPortInfo[] {
    if (!this.access) return [];
    return Array.from(this.access.outputs.values()).map((p) => ({
      id: p.id,
      name: p.name ?? 'Unknown Output',
      manufacturer: p.manufacturer ?? '',
      state: p.state,
    }));
  }

  getSelectedInputId(): string | null {
    return this.selectedInput?.id ?? null;
  }

  getSelectedOutputId(): string | null {
    return this.selectedOutput?.id ?? null;
  }

  selectInput(id: string | null): void {
    if (this.selectedInput) {
      this.selectedInput.onmidimessage = null;
    }
    this.selectedInput = id && this.access ? this.access.inputs.get(id) ?? null : null;
    if (this.selectedInput) {
      this.selectedInput.onmidimessage = (event: MIDIMessageEvent) => {
        if (!event.data) return;
        const copy = new Uint8Array(event.data);
        this.handleIncoming(copy, event.timeStamp);
      };
      if (this.demoMode) {
        this.demoMode = false;
        this.setStatus(this.selectedOutput ? 'connected' : 'disconnected');
      }
    }
    this.notifyPortListeners();
  }

  selectOutput(id: string | null): void {
    this.selectedOutput = id && this.access ? this.access.outputs.get(id) ?? null : null;
    if (this.selectedOutput) {
      if (this.demoMode) {
        this.demoMode = false;
      }
      this.setStatus('connected');
    } else if (this.demoMode) {
      this.setStatus('demo');
    } else {
      this.setStatus('disconnected');
    }
    this.notifyPortListeners();
  }

  /**
   * Injects a synthetic incoming MIDI message (used by the virtual keyboard and tests).
   */
  injectIncomingMessage(data: Uint8Array, timestamp = Date.now()): void {
    this.handleIncoming(data, timestamp);
  }

  private handleIncoming(data: Uint8Array, timestamp: number): void {
    this.emitLog('rx', data);
    for (const listener of this.messageListeners) {
      listener(data, timestamp);
    }
  }

  private sendRaw(bytes: Uint8Array): void {
    if (!this.demoMode && this.selectedOutput) {
      try {
        this.selectedOutput.send(bytes);
      } catch {
        // Ignore transient port write errors during hot-unplug
      }
    }
    this.emitLog('tx', bytes);
  }

  sendNoteOn(channel: number, note: number, velocity: number): void {
    const ch = clampChannel(channel) - 1;
    this.sendRaw(new Uint8Array([0x90 | ch, clamp7(note), clamp7(velocity)]));
  }

  sendNoteOff(channel: number, note: number, velocity = 0): void {
    const ch = clampChannel(channel) - 1;
    this.sendRaw(new Uint8Array([0x80 | ch, clamp7(note), clamp7(velocity)]));
  }

  sendCC(channel: number, cc: number, value: number): void {
    const ch = clampChannel(channel) - 1;
    this.sendRaw(new Uint8Array([0xb0 | ch, clamp7(cc), clamp7(value)]));
  }

  sendPitchBend(channel: number, value: number): void {
    const ch = clampChannel(channel) - 1;
    const clamped = Math.max(0, Math.min(16383, Math.round(value)));
    const lsb = clamped & 0x7f;
    const msb = (clamped >> 7) & 0x7f;
    this.sendRaw(new Uint8Array([0xe0 | ch, lsb, msb]));
  }

  sendProgramChange(
    channel: number,
    bankMsb: number,
    bankLsb: number,
    program: number,
  ): void {
    const ch = clampChannel(channel);
    this.sendCC(ch, 0, clamp7(bankMsb));
    this.sendCC(ch, 32, clamp7(bankLsb));
    this.sendRaw(new Uint8Array([0xc0 | (ch - 1), clamp7(program)]));
  }

  /**
   * Enqueues a SysEx message onto the paced queue so rapid parameter bursts
   * do not overrun the VR-09 hardware MIDI buffer.
   */
  sendSysEx(bytes: Uint8Array): void {
    this.sysexQueue.push(new Uint8Array(bytes));
    if (this.sysexTimer === null) {
      this.drainSysExQueue();
    }
  }

  private drainSysExQueue(): void {
    const next = this.sysexQueue.shift();
    if (!next) {
      this.sysexTimer = null;
      return;
    }

    this.sendRaw(next);

    this.sysexTimer = setTimeout(() => {
      this.sysexTimer = null;
      if (this.sysexQueue.length > 0) {
        this.drainSysExQueue();
      }
    }, this.sysexIntervalMs);
  }

  getPendingSysExCount(): number {
    return this.sysexQueue.length;
  }

  clearSysExQueue(): void {
    this.sysexQueue = [];
    if (this.sysexTimer !== null) {
      clearTimeout(this.sysexTimer);
      this.sysexTimer = null;
    }
  }

  /**
   * Sends a single-byte MIDI System Realtime message (e.g., 0xF8 Clock, 0xFA Start, 0xFC Stop)
   * immediately, bypassing the paced SysEx queue.
   */
  sendRealtime(byte: number): void {
    this.sendRaw(new Uint8Array([byte & 0xff]));
  }

  /**
   * Sends MIDI Local Control On (127) or Off (0) via CC 122 on the given channel.
   */
  sendLocalControl(channel: number, on: boolean): void {
    this.sendCC(channel, 122, on ? 127 : 0);
  }

  /**
   * Emergency MIDI Panic across all 16 channels:
   * CC 64 = 0 (Sustain Off), CC 123 = 0 (All Notes Off), CC 120 = 0 (All Sound Off).
   */
  sendPanicAllChannels(): void {
    for (let ch = 1; ch <= 16; ch++) {
      this.sendCC(ch, 64, 0);
      this.sendCC(ch, 123, 0);
      this.sendCC(ch, 120, 0);
    }
  }

  onMessage(listener: MidiMessageListener): () => void {
    this.messageListeners.add(listener);
    return () => {
      this.messageListeners.delete(listener);
    };
  }

  onLog(listener: MidiLogListener): () => void {
    this.logListeners.add(listener);
    return () => {
      this.logListeners.delete(listener);
    };
  }

  onStatusChange(listener: MidiStatusListener): () => void {
    this.statusListeners.add(listener);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  onPortsChange(listener: () => void): () => void {
    this.portListeners.add(listener);
    return () => {
      this.portListeners.delete(listener);
    };
  }

  private setStatus(next: MidiConnectionStatus): void {
    if (this.status === next) return;
    this.status = next;
    for (const listener of this.statusListeners) {
      listener(next);
    }
  }

  private notifyPortListeners(): void {
    for (const listener of this.portListeners) {
      listener();
    }
  }

  private emitLog(direction: MidiLogDirection, bytes: Uint8Array): void {
    if (this.logListeners.size === 0) return;
    const { type, channel, summary } = classifyMessage(bytes);
    const entry: MidiLogEntry = {
      id: `midi-${++logSeq}`,
      timestamp: Date.now(),
      direction,
      type,
      channel,
      summary,
      hex: toHex(bytes),
    };
    for (const listener of this.logListeners) {
      listener(entry);
    }
  }
}

export const midiService = new MidiService();
