// SPDX-License-Identifier: MIT
/**
 * Pitch detection for the TUNE tab. Pure functions, no DOM, so node:test can run them.
 *
 * Detector: McLeod Pitch Method (MPM). The normalized square difference function (NSDF)
 * is computed from an FFT autocorrelation so an 8192-sample window stays cheap on phones.
 * Peaks are refined with parabolic interpolation. An RMS gate drops silence, a clarity
 * threshold drops noise, and an octave guard catches the strong 2nd harmonic of piano bass.
 */

export const NOTE_NAMES = [
  "C",
  "C#",
  "D",
  "D#",
  "E",
  "F",
  "F#",
  "G",
  "G#",
  "A",
  "A#",
  "B",
] as const;

export const DEFAULT_A4 = 440;
export const MIN_A4 = 415;
export const MAX_A4 = 466;

/** Piano range: A0 (MIDI 21) to C8 (MIDI 108). */
export const PIANO_LOW_MIDI = 21;
export const PIANO_HIGH_MIDI = 108;

export type NoteReading = {
  midi: number;
  name: string;
  octave: number;
  /** Signed cents from the nearest equal-tempered note, -50..+50. */
  cents: number;
  /** Target frequency of the nearest note at the current A4. */
  target: number;
};

export function clampA4(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_A4;
  return Math.min(MAX_A4, Math.max(MIN_A4, Math.round(value * 10) / 10));
}

export function midiToFrequency(midi: number, a4 = DEFAULT_A4): number {
  return a4 * 2 ** ((midi - 69) / 12);
}

export function frequencyToMidi(freq: number, a4 = DEFAULT_A4): number {
  return 69 + 12 * Math.log2(freq / a4);
}

export function midiName(midi: number): { name: string; octave: number } {
  const index = ((midi % 12) + 12) % 12;
  return { name: NOTE_NAMES[index] ?? "C", octave: Math.floor(midi / 12) - 1 };
}

export function noteLabel(midi: number): string {
  const { name, octave } = midiName(midi);
  return `${name}${octave}`;
}

export function centsBetween(freq: number, ref: number): number {
  return 1200 * Math.log2(freq / ref);
}

export function readNote(freq: number, a4 = DEFAULT_A4): NoteReading {
  const exact = frequencyToMidi(freq, a4);
  const midi = Math.round(exact);
  const { name, octave } = midiName(midi);
  return { midi, name, octave, cents: (exact - midi) * 100, target: midiToFrequency(midi, a4) };
}

export function rms(samples: ArrayLike<number>): number {
  let sum = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const v = samples[i] ?? 0;
    sum += v * v;
  }
  return samples.length ? Math.sqrt(sum / samples.length) : 0;
}

/** In-place iterative radix-2 FFT. `re` and `im` length must be a power of two. */
function fft(re: Float64Array, im: Float64Array, inverse = false): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i += 1) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j]!, re[i]!];
      [im[i], im[j]] = [im[j]!, im[i]!];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = ((inverse ? 2 : -2) * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    const half = len >> 1;
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < half; k += 1) {
        const a = i + k;
        const b = a + half;
        const xr = re[b]! * cr - im[b]! * ci;
        const xi = re[b]! * ci + im[b]! * cr;
        re[b] = re[a]! - xr;
        im[b] = im[a]! - xi;
        re[a] = re[a]! + xr;
        im[a] = im[a]! + xi;
        const nr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = nr;
      }
    }
  }
  if (inverse) {
    for (let i = 0; i < n; i += 1) {
      re[i] = re[i]! / n;
      im[i] = im[i]! / n;
    }
  }
}

/** NSDF n(tau) = 2 r(tau) / m(tau) for tau in [0, maxLag). Values fall in [-1, 1]. */
export function nsdf(samples: ArrayLike<number>, maxLag: number): Float64Array {
  const n = samples.length;
  let size = 1;
  while (size < 2 * n) size <<= 1;
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  let mean = 0;
  for (let i = 0; i < n; i += 1) mean += samples[i] ?? 0;
  mean /= n || 1;
  for (let i = 0; i < n; i += 1) re[i] = (samples[i] ?? 0) - mean;
  const x = re.slice(0, n);
  fft(re, im);
  for (let i = 0; i < size; i += 1) {
    re[i] = re[i]! * re[i]! + im[i]! * im[i]!;
    im[i] = 0;
  }
  fft(re, im, true);
  const out = new Float64Array(maxLag);
  // m(tau) = sum_{j<n-tau} x_j^2 + x_{j+tau}^2, updated incrementally.
  let m = 0;
  for (let i = 0; i < n; i += 1) m += 2 * x[i]! * x[i]!;
  for (let tau = 0; tau < maxLag; tau += 1) {
    if (tau > 0) {
      const head = x[tau - 1]!;
      const tail = x[n - tau]!;
      m -= head * head + tail * tail;
    }
    out[tau] = m > 1e-12 ? (2 * re[tau]!) / m : 0;
  }
  return out;
}

function parabolic(values: Float64Array, i: number): { x: number; y: number } {
  const a = values[i - 1];
  const b = values[i]!;
  const c = values[i + 1];
  if (a === undefined || c === undefined) return { x: i, y: b };
  const denom = a - 2 * b + c;
  if (Math.abs(denom) < 1e-12) return { x: i, y: b };
  const shift = (0.5 * (a - c)) / denom;
  return { x: i + shift, y: b - 0.25 * (a - c) * shift };
}

export type DetectOptions = {
  sampleRate: number;
  minFreq?: number;
  maxFreq?: number;
  /** Below this RMS the frame is treated as silence. */
  rmsGate?: number;
  /** Minimum NSDF peak height to trust a pitch. */
  clarityThreshold?: number;
  /** MPM "k": first key maximum at or above k * highest is the period. */
  peakRatio?: number;
};

export type PitchResult =
  | { kind: "pitch"; freq: number; clarity: number; rms: number }
  | { kind: "silent"; rms: number }
  | { kind: "unclear"; rms: number; clarity: number };

export const DETECT_DEFAULTS = {
  minFreq: 26,
  maxFreq: 4500,
  rmsGate: 0.006,
  clarityThreshold: 0.72,
  peakRatio: 0.88,
} as const;

/** One frame of MPM pitch detection. */
export function detectPitch(samples: ArrayLike<number>, options: DetectOptions): PitchResult {
  const sampleRate = options.sampleRate;
  const minFreq = options.minFreq ?? DETECT_DEFAULTS.minFreq;
  const maxFreq = options.maxFreq ?? DETECT_DEFAULTS.maxFreq;
  const gate = options.rmsGate ?? DETECT_DEFAULTS.rmsGate;
  const threshold = options.clarityThreshold ?? DETECT_DEFAULTS.clarityThreshold;
  const k = options.peakRatio ?? DETECT_DEFAULTS.peakRatio;

  const level = rms(samples);
  if (level < gate) return { kind: "silent", rms: level };

  const maxLag = Math.min(Math.floor(samples.length / 2), Math.ceil(sampleRate / minFreq) * 2 + 2);
  const minLag = Math.max(2, Math.floor(sampleRate / maxFreq));
  const curve = nsdf(samples, maxLag);

  // Key maxima: the highest point between each positive-going and negative-going zero crossing.
  const peaks: number[] = [];
  let tau = 1;
  while (tau < maxLag && curve[tau]! > 0) tau += 1; // skip the lag-0 lobe
  let best = -1;
  let bestIndex = -1;
  for (; tau < maxLag - 1; tau += 1) {
    const v = curve[tau]!;
    if (v > 0) {
      if (v > best) {
        best = v;
        bestIndex = tau;
      }
    } else if (bestIndex >= 0) {
      peaks.push(bestIndex);
      best = -1;
      bestIndex = -1;
    }
  }
  if (bestIndex >= 0) peaks.push(bestIndex);

  const usable = peaks.filter((p) => p >= minLag);
  if (usable.length === 0) return { kind: "unclear", rms: level, clarity: 0 };

  const refined = usable.map((p) => parabolic(curve, p));
  const lowestLagLimit = sampleRate / minFreq;
  const inRange = refined.filter((p) => p.x <= lowestLagLimit);
  if (inRange.length === 0) return { kind: "unclear", rms: level, clarity: 0 };
  const highest = Math.max(...inRange.map((p) => p.y));
  let pick = inRange.find((p) => p.y >= k * highest) ?? inRange[0]!;

  // Octave guard: a dominant 2nd harmonic makes the half-period peak pass the k test.
  // If a peak near twice the lag is clearly stronger, the real period is the longer one.
  const double = inRange.find((p) => Math.abs(p.x - 2 * pick.x) < Math.max(2, pick.x * 0.03));
  if (double && double.y > pick.y + 0.06) pick = double;

  if (pick.y < threshold) return { kind: "unclear", rms: level, clarity: pick.y };
  return { kind: "pitch", freq: sampleRate / pick.x, clarity: Math.min(1, pick.y), rms: level };
}

/**
 * Light smoothing across frames: median of the last few readings in cents, reset on a jump
 * larger than a semitone held for two frames, and an octave-jump guard against single frames.
 */
export class PitchSmoother {
  private readonly size: number;
  private history: number[] = [];
  private pendingJump = 0;

  constructor(size = 5) {
    this.size = size;
  }

  reset(): void {
    this.history = [];
    this.pendingJump = 0;
  }

  push(freq: number): number {
    const last = this.history.at(-1);
    if (last !== undefined) {
      const jump = centsBetween(freq, last);
      const octaveFlip = Math.abs(Math.abs(jump) - 1200) < 60;
      if (Math.abs(jump) > 100) {
        this.pendingJump += 1;
        // One stray frame (often an octave flip) is ignored; two in a row means a new note.
        if (this.pendingJump < (octaveFlip ? 3 : 2)) return this.value();
        this.history = [];
      }
    }
    this.pendingJump = 0;
    this.history.push(freq);
    if (this.history.length > this.size) this.history.shift();
    return this.value();
  }

  value(): number {
    const sorted = [...this.history].sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)] ?? 0;
  }
}

/** The 88 piano keys as options for the reference tone picker. */
export function pianoKeys(): { midi: number; label: string }[] {
  const keys: { midi: number; label: string }[] = [];
  for (let midi = PIANO_LOW_MIDI; midi <= PIANO_HIGH_MIDI; midi += 1) {
    keys.push({ midi, label: noteLabel(midi) });
  }
  return keys;
}
