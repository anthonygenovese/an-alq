// SPDX-License-Identifier: MIT
import assert from "node:assert/strict";
import test from "node:test";
import {
  PitchSmoother,
  centsBetween,
  clampA4,
  detectPitch,
  frequencyToMidi,
  midiName,
  midiToFrequency,
  noteLabel,
  pianoKeys,
  readNote,
} from "../lib/tuner/pitch.ts";

const SR = 48000;
const N = 8192;

function sine(freq: number, amp = 0.3, sr = SR, n = N): Float64Array {
  const out = new Float64Array(n);
  for (let i = 0; i < n; i += 1) out[i] = amp * Math.sin((2 * Math.PI * freq * i) / sr);
  return out;
}

/**
 * Piano-like tone: stretched (inharmonic) partials f_n = n f0 sqrt(1 + B n^2), a strong
 * 2nd harmonic, a weak fundamental for bass notes, and an exponential decay.
 */
function pianoLike(f0: number, opts: { B?: number; weakFundamental?: boolean; sr?: number } = {}) {
  const sr = opts.sr ?? SR;
  const B = opts.B ?? 0.0004;
  const amps = opts.weakFundamental
    ? [0.25, 1, 0.7, 0.5, 0.35, 0.25]
    : [1, 0.8, 0.45, 0.3, 0.2, 0.12];
  const out = new Float64Array(N);
  for (let h = 0; h < amps.length; h += 1) {
    const n = h + 1;
    const fn = n * f0 * Math.sqrt(1 + B * n * n);
    if (fn >= sr / 2) break;
    for (let i = 0; i < N; i += 1) {
      const t = i / sr;
      out[i] = out[i]! + 0.1 * amps[h]! * Math.exp(-3 * t) * Math.sin(2 * Math.PI * fn * t + h);
    }
  }
  return out;
}

function detectedCents(freq: number, buf: Float64Array, sr = SR): number {
  const r = detectPitch(buf, { sampleRate: sr });
  assert.equal(r.kind, "pitch", `no pitch for ${freq} Hz: ${JSON.stringify(r)}`);
  return r.kind === "pitch" ? centsBetween(r.freq, freq) : NaN;
}

test("note math: A4, C4, A0, C8 and naming", () => {
  assert.equal(midiToFrequency(69), 440);
  assert.ok(Math.abs(midiToFrequency(60) - 261.6256) < 1e-3);
  assert.ok(Math.abs(midiToFrequency(21) - 27.5) < 1e-9);
  assert.ok(Math.abs(midiToFrequency(108) - 4186.009) < 1e-2);
  assert.equal(frequencyToMidi(440), 69);
  assert.deepEqual(midiName(61), { name: "C#", octave: 4 });
  assert.equal(noteLabel(21), "A0");
  assert.equal(noteLabel(108), "C8");
  assert.equal(pianoKeys().length, 88);
});

test("readNote reports signed cents and honours a custom A4", () => {
  const sharp = readNote(440 * 2 ** (12 / 1200));
  assert.equal(sharp.name, "A");
  assert.equal(sharp.octave, 4);
  assert.ok(Math.abs(sharp.cents - 12) < 1e-9);
  const flat = readNote(440 * 2 ** (-30 / 1200));
  assert.ok(Math.abs(flat.cents + 30) < 1e-9);
  const baroque = readNote(415, 415);
  assert.equal(baroque.name, "A");
  assert.ok(Math.abs(baroque.cents) < 1e-9);
  assert.equal(readNote(442, 442).target, 442);
});

test("clampA4 keeps A4 in a sane range", () => {
  assert.equal(clampA4(Number.NaN), 440);
  assert.equal(clampA4(300), 415);
  assert.equal(clampA4(500), 466);
  assert.equal(clampA4(441.23), 441.2);
});

test("silence and noise are gated", () => {
  assert.equal(detectPitch(new Float64Array(N), { sampleRate: SR }).kind, "silent");
  let seed = 7;
  const noise = new Float64Array(N).map(() => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return (seed / 2147483648 - 0.5) * 0.4;
  });
  assert.notEqual(detectPitch(noise, { sampleRate: SR }).kind, "pitch");
});

for (const midi of [21, 33, 45, 57, 69, 81, 96, 108]) {
  const f = midiToFrequency(midi);
  test(`pure sine ${noteLabel(midi)} (${f.toFixed(2)} Hz) within 1 cent`, () => {
    assert.ok(Math.abs(detectedCents(f, sine(f))) < 1, noteLabel(midi));
  });
}

for (const offset of [-25, -7, 3, 18, 42]) {
  test(`sine A4 ${offset > 0 ? "+" : ""}${offset}c reads back the offset`, () => {
    const f = 440 * 2 ** (offset / 1200);
    const r = detectPitch(sine(f), { sampleRate: SR });
    assert.equal(r.kind, "pitch");
    if (r.kind === "pitch") assert.ok(Math.abs(readNote(r.freq).cents - offset) < 1);
  });
}

for (const [midi, weak] of [
  [21, true],
  [33, true],
  [45, false],
  [69, false],
  [88, false],
] as const) {
  const f = midiToFrequency(midi);
  test(`piano-like ${noteLabel(midi)} lands on the right note, no octave error`, () => {
    const r = detectPitch(pianoLike(f, { weakFundamental: weak }), { sampleRate: SR });
    assert.equal(r.kind, "pitch");
    if (r.kind === "pitch") {
      const reading = readNote(r.freq);
      assert.equal(noteLabel(reading.midi), noteLabel(midi));
      // Stretched partials pull the reading slightly sharp. Keep it within a tuner's tolerance.
      assert.ok(Math.abs(reading.cents) < 8, `${reading.cents.toFixed(2)}c`);
    }
  });
}

test("piano-like A2 at 44.1 kHz with an offset", () => {
  const f = 110 * 2 ** (10 / 1200);
  const r = detectPitch(pianoLike(f, { sr: 44100 }), { sampleRate: 44100 });
  assert.equal(r.kind, "pitch");
  if (r.kind === "pitch") assert.ok(Math.abs(readNote(r.freq).cents - 10) < 4);
});

test("smoother: median, ignores one octave flip, follows a real note change", () => {
  const s = new PitchSmoother(5);
  for (const f of [440, 441, 439, 440.5]) s.push(f);
  assert.ok(Math.abs(s.value() - 440.25) < 1);
  assert.ok(Math.abs(s.push(880) - 440) < 1.5, "single octave flip ignored");
  assert.ok(Math.abs(s.push(440) - 440) < 1.5);
  s.push(523.25);
  const moved = s.push(523.25);
  assert.ok(Math.abs(moved - 523.25) < 0.01, "two frames of a new note switch over");
  s.reset();
  assert.equal(s.value(), 0);
});
