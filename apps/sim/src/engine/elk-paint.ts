// SPDX-License-Identifier: MIT
/**
 * Synthetic ELK waterfall rows. Axis positions are sim-unit band lanes
 * (L/S/C/X/Q), not frequencies. Q is a training lane from the domain spec.
 * The emitter catalog has no Q-band model, and this file does not add one.
 */
import { mulberry32 } from "./prng.js";

export const SIM_BANDS = ["L", "S", "C", "X", "Q"] as const;
export type SimBand = (typeof SIM_BANDS)[number];

export const ELK_BINS = 240;
export const ELK_ROWS = 96;

export const LIBRARY_NOTE =
  "ELK entries are category strings from the domain spec. This repository's emitter catalog is a small fictional archetype list, not a 40,000-entry library. No catalog id is used for an ELK role.";

/** Inclusive sim-unit ranges from the domain signature profile. */
export const ELK_SUITE = [
  {
    role: "ELK-S",
    category: "S-band long-range search radar, circular-scan variant",
    band: "S",
    interval: [8, 12],
    width: [4, 6],
  },
  {
    role: "ELK-X",
    category: "X-band fire-control radar, search-to-track variant",
    band: "X",
    interval: [1, 2],
    width: [0.5, 1],
  },
  {
    role: "ELK-L",
    category: "L-band frequency-hopping comms link",
    band: "L",
    interval: [2, 4],
    width: [0.5, 1],
  },
  {
    role: "ELK-C",
    category: "C-band frequency-agile pulse-Doppler radar",
    band: "C",
    interval: [2, 4],
    width: [1, 2],
  },
  {
    role: "ELK-Q",
    category: "Q-band short-range seeker-style emitter",
    band: "Q",
    interval: [0.2, 0.5],
    width: [0.2, 0.4],
  },
] as const;

export interface DrawnParameter {
  role: string;
  category: string;
  band: SimBand;
  /** Illustrative sim units, inside the profile range. */
  interval: number;
  width: number;
}

export function drawElkParameters(seed: number): DrawnParameter[] {
  const rng = mulberry32(seed >>> 0);
  return ELK_SUITE.map((entry) => ({
    role: entry.role,
    category: entry.category,
    band: entry.band,
    interval: snap(rng, entry.interval[0], entry.interval[1]),
    width: snap(rng, entry.width[0], entry.width[1]),
  }));
}

export interface ElkPaint {
  band: SimBand;
  kind: "pulse" | "chirp" | "hop" | "mask" | "cover";
  scan: "circular" | "sector" | "steady" | "conical" | "none";
  dense: boolean;
  duty: "low" | "high";
  agile: boolean;
  fromRow: number;
  untilRow: number;
  amp: number;
  /** -1..1 shift inside the band lane, so two S-band lines can separate. */
  offset: number;
}

export function elkLine(
  band: SimBand,
  kind: ElkPaint["kind"],
  extra: Partial<Omit<ElkPaint, "band" | "kind">> = {},
): ElkPaint {
  return {
    band,
    kind,
    scan: "steady",
    dense: false,
    duty: "high",
    agile: false,
    fromRow: 0,
    untilRow: 10_000,
    amp: 0.9,
    offset: 0,
    ...extra,
  };
}

const LANE: Record<SimBand, readonly [number, number]> = {
  L: [0.05, 0.17],
  S: [0.24, 0.4],
  C: [0.46, 0.58],
  X: [0.64, 0.8],
  Q: [0.86, 0.96],
};

export function laneSpan(band: SimBand, bins: number): { lo: number; hi: number; mid: number } {
  const pair = LANE[band];
  const lo = Math.floor(pair[0] * (bins - 1));
  const hi = Math.ceil(pair[1] * (bins - 1));
  return { lo, hi, mid: Math.round(((pair[0] + pair[1]) / 2) * (bins - 1)) };
}

export function laneEnergy(row: Float32Array, band: SimBand): number {
  const { lo, hi } = laneSpan(band, row.length);
  let sum = 0;
  for (let i = lo; i <= hi; i += 1) sum += row[i] ?? 0;
  return sum;
}

export function sampleElkRow(input: {
  paints: readonly ElkPaint[];
  row: number;
  seed: number;
  bins?: number;
}): Float32Array {
  const bins = input.bins ?? ELK_BINS;
  const out = new Float32Array(bins);
  const rng = mulberry32((input.seed ^ Math.imul(input.row + 1, 0x9e3779b1)) >>> 0);
  for (let i = 0; i < bins; i += 1) out[i] = 0.04 * rng() * rng();
  for (const paint of input.paints) {
    if (input.row < paint.fromRow || input.row >= paint.untilRow) continue;
    paintMark(out, paint, input.row, bins, rng);
  }
  return out;
}

function paintMark(
  row: Float32Array,
  paint: ElkPaint,
  rowIndex: number,
  bins: number,
  rng: () => number,
): void {
  if (paint.kind === "mask") {
    wash(row, "S", bins, 0.5 * paint.amp, rng);
    wash(row, "X", bins, 0.46 * paint.amp, rng);
    return;
  }
  if (paint.kind === "cover") {
    if (rowIndex % 9 === 4) {
      tick(row, laneSpan("S", bins).mid - 4, paint.amp * 0.7, 1.4);
      tick(row, laneSpan("X", bins).mid + 5, paint.amp * 0.65, 1.4);
    }
    return;
  }
  const gate = scanGate(paint, rowIndex);
  if (gate <= 0.02) return;
  if (paint.kind === "hop") {
    const burst = paint.duty === "low" ? 10 : 16;
    const gap = paint.duty === "low" ? 22 : 8;
    if (rowIndex % (burst + gap) >= burst) return;
    const { lo, hi } = laneSpan(paint.band, bins);
    const channel = Math.floor(rowIndex / 3) % 5;
    const center = lo + ((channel + 0.5) / 5) * (hi - lo);
    tick(row, center, paint.amp * gate, 1.5);
    return;
  }
  const { lo, hi, mid } = laneSpan(paint.band, bins);
  const shifted = mid + paint.offset * (hi - lo) * 0.35;
  if (paint.kind === "chirp") {
    const period = paint.dense ? 5 : 8;
    const phase = (rowIndex % period) / period;
    const span = (hi - lo) * (paint.agile ? 0.8 : 0.28);
    const origin = paint.agile ? lo : shifted - span / 2;
    if (paint.dense || rowIndex % period < 2)
      tick(row, origin + phase * span, paint.amp * gate, 1.3);
    return;
  }
  const period = paint.dense ? 4 : 14;
  if (rowIndex % period >= 2) {
    tick(row, shifted, paint.amp * gate * 0.05, 1.6);
    return;
  }
  tick(row, shifted, paint.amp * gate, paint.dense ? 1.2 : 2);
}

function scanGate(paint: ElkPaint, rowIndex: number): number {
  if (paint.scan === "circular") {
    const beam = Math.sin(rowIndex / 24);
    return beam > 0 ? beam * beam : 0.05;
  }
  if (paint.scan === "sector") {
    const beam = Math.sin(rowIndex / 9);
    return beam > 0 ? 0.35 + 0.65 * beam * beam : 0.12;
  }
  if (paint.scan === "conical") {
    return 0.55 + 0.45 * Math.sin(rowIndex / 4);
  }
  return 1;
}

function wash(
  row: Float32Array,
  band: SimBand,
  bins: number,
  amp: number,
  rng: () => number,
): void {
  const { lo, hi } = laneSpan(band, bins);
  for (let i = lo; i <= hi; i += 1) add(row, i, amp * (0.4 + 0.6 * rng()));
}

function tick(row: Float32Array, center: number, amp: number, half: number): void {
  const left = Math.floor(center - half - 1);
  const right = Math.ceil(center + half + 1);
  for (let i = left; i <= right; i += 1) {
    const d = (i - center) / Math.max(0.7, half / 2);
    add(row, i, amp * Math.exp(-d * d));
  }
}

function add(row: Float32Array, index: number, value: number): void {
  if (index < 0 || index >= row.length) return;
  row[index] = Math.min(1.4, (row[index] ?? 0) + value);
}

function snap(rng: () => number, min: number, max: number): number {
  const value = min + (max - min) * rng();
  return Math.round(value * 100) / 100;
}
