// SPDX-License-Identifier: MIT
/**
 * Reference tones for the TUNE tab, behind a small interface so a sampled piano (Geno's own
 * baby grand, later) can replace the oscillator without touching the screen.
 */
export interface ToneSource {
  readonly id: string;
  readonly label: string;
  /** Start, or retune if already playing. */
  play(frequency: number): void;
  stop(): void;
  readonly playing: boolean;
  dispose(): void;
}

export type ToneSourceFactory = (context: AudioContext) => ToneSource;

/** A soft triangle-wave tone with short attack and release ramps so it never clicks. */
export class OscillatorToneSource implements ToneSource {
  readonly id = "oscillator";
  readonly label = "Pure tone";
  private readonly context: AudioContext;
  private readonly output: GainNode;
  private osc: OscillatorNode | null = null;

  constructor(
    context: AudioContext,
    private readonly level = 0.18,
  ) {
    this.context = context;
    this.output = context.createGain();
    this.output.gain.value = 0;
    this.output.connect(context.destination);
  }

  get playing(): boolean {
    return this.osc !== null;
  }

  play(frequency: number): void {
    const now = this.context.currentTime;
    if (this.osc) {
      this.osc.frequency.setTargetAtTime(frequency, now, 0.01);
      return;
    }
    const osc = this.context.createOscillator();
    osc.type = "triangle";
    osc.frequency.value = frequency;
    osc.connect(this.output);
    this.output.gain.cancelScheduledValues(now);
    this.output.gain.setValueAtTime(0, now);
    this.output.gain.linearRampToValueAtTime(this.level, now + 0.03);
    osc.start(now);
    this.osc = osc;
  }

  stop(): void {
    const osc = this.osc;
    if (!osc) return;
    this.osc = null;
    const now = this.context.currentTime;
    this.output.gain.cancelScheduledValues(now);
    this.output.gain.setValueAtTime(this.output.gain.value, now);
    this.output.gain.linearRampToValueAtTime(0, now + 0.06);
    osc.stop(now + 0.08);
    osc.onended = () => osc.disconnect();
  }

  dispose(): void {
    this.stop();
    this.output.disconnect();
  }
}

export const oscillatorTone: ToneSourceFactory = (context) => new OscillatorToneSource(context);
