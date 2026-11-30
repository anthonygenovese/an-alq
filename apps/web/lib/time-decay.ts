// SPDX-License-Identifier: MIT
/**
 * The one client-side time-decay mechanism. RELAY (live view) and FEED (archive) both render
 * watch-bot cards through this module, so every knob lives in DECAY_CONFIG and only there.
 *
 * Pure functions, no DOM. Every call takes `now`, so tests pin the clock and stay deterministic.
 */

const HOUR_MS = 60 * 60 * 1000;

export const DECAY_CONFIG = {
  /** Live window. 24 h keeps a full day of drops (Spy's three, the dailies) on RELAY. */
  WINDOW_HOURS: 24,
  /** Window choices offered on RELAY. 12 h is the tighter "today only" view. */
  WINDOW_HOURS_OPTIONS: [24, 12] as const,
  /**
   * Per-bot cap. At most this many of one bot's newest cards are on the circle at once,
   * so a busy bot (Defense posts ~10 lines a digest) cannot crowd out the others.
   * 20 is one third of the circle ceiling, so at least three bots always fit.
   */
  PER_BOT_MAX_VISIBLE: 20,
  /**
   * Whole-circle ceiling. 60 cards is about what reads on a phone in one sitting and what the
   * circle can draw as separate dots. Above it, decay speeds up (see ACCEL_EXPONENT).
   */
  CIRCLE_MAX_VISIBLE: 60,
  /**
   * accel = max(1, N / CIRCLE_MAX_VISIBLE) ^ ACCEL_EXPONENT, effective window = W / accel.
   * With k = 1 and cards arriving at a steady rate, the number still inside W / accel is
   * about N / accel = CIRCLE_MAX_VISIBLE, so the circle settles at its ceiling instead of
   * overshooting (k > 1) or staying crowded (k < 1). A hard cap still trims any burst.
   */
  ACCEL_EXPONENT: 1,
  /** Full strength for the first quarter of the (effective) window. */
  HOLD_FRACTION: 0.25,
  /** Opacity right before a card drops off. */
  FLOOR_OPACITY: 0.28,
  /** Re-evaluate about once a minute, never per frame. */
  TICK_MS: 60 * 1000,
} as const;

export type WindowHours = (typeof DECAY_CONFIG.WINDOW_HOURS_OPTIONS)[number];

export const DECAY_WINDOW_MS = DECAY_CONFIG.WINDOW_HOURS * HOUR_MS;
export const DECAY_TICK_MS = DECAY_CONFIG.TICK_MS;

export function windowMs(hours: number = DECAY_CONFIG.WINDOW_HOURS): number {
  return hours * HOUR_MS;
}

export function isWindowHours(value: unknown): value is WindowHours {
  return DECAY_CONFIG.WINDOW_HOURS_OPTIONS.some((option) => option === value);
}

export type DecayState = {
  /** Real age in ms. Items from the future (clock skew) count as age 0. */
  ageMs: number;
  /** 1 when brand new, 0 at the (effective) window edge. Drives the decaying circle. */
  remaining: number;
  /** Card opacity from the curve. 0 once dropped. */
  opacity: number;
  /** False once the item is older than the (effective) window. */
  visible: boolean;
};

/**
 * The curve: hold at 1 for HOLD_FRACTION of the window, then a cosine ease down to
 * FLOOR_OPACITY at the window edge, then drop (visible = false).
 */
export function decayAt(
  publishedAtMs: number,
  now: number,
  window: number = DECAY_WINDOW_MS,
): DecayState {
  const ageMs = Math.max(0, now - publishedAtMs);
  if (!Number.isFinite(publishedAtMs) || !(window > 0) || ageMs > window) {
    return { ageMs, remaining: 0, opacity: 0, visible: false };
  }
  const t = ageMs / window;
  const hold = DECAY_CONFIG.HOLD_FRACTION;
  const floor = DECAY_CONFIG.FLOOR_OPACITY;
  let opacity = 1;
  if (t > hold) {
    const fade = (t - hold) / (1 - hold);
    opacity = floor + (1 - floor) * ((1 + Math.cos(Math.PI * fade)) / 2);
  }
  return { ageMs, remaining: 1 - t, opacity, visible: true };
}

/** accel = max(1, N / CIRCLE_MAX_VISIBLE) ^ ACCEL_EXPONENT. */
export function accelFactor(
  count: number,
  ceiling: number = DECAY_CONFIG.CIRCLE_MAX_VISIBLE,
  exponent: number = DECAY_CONFIG.ACCEL_EXPONENT,
): number {
  return Math.max(1, count / ceiling) ** exponent;
}

export type Decayable = { id: string; bot: string; publishedAt: string };

export type CircleEntry<T> = { item: T; decay: DecayState };

export type CircleResult<T> = {
  entries: CircleEntry<T>[];
  /** Cards inside the base window, before any cap. */
  inWindow: number;
  /** Cards left after the per-bot cap; this is N in the accel formula. */
  afterBotCap: number;
  accel: number;
  effectiveWindowMs: number;
  baseWindowMs: number;
};

export type CircleOptions = {
  windowHours?: number;
  perBotMax?: number;
  circleMax?: number;
  exponent?: number;
};

const newestFirst = <T extends Decayable>(a: { item: T; t: number }, b: { item: T; t: number }) =>
  b.t - a.t || (a.item.id < b.item.id ? -1 : a.item.id > b.item.id ? 1 : 0);

/**
 * The live circle, deterministic for a given `now`:
 * 1. keep cards whose age is within the base window W;
 * 2. per bot, keep only the newest PER_BOT_MAX_VISIBLE;
 * 3. N = what is left; accel = max(1, N / CIRCLE_MAX_VISIBLE)^k; effective window W / accel;
 * 4. decay every card against the effective window and drop the ones past it;
 * 5. hard-cap to the newest CIRCLE_MAX_VISIBLE.
 */
export function liveCircle<T extends Decayable>(
  items: readonly T[],
  now: number,
  options: CircleOptions = {},
): CircleResult<T> {
  const base = windowMs(options.windowHours ?? DECAY_CONFIG.WINDOW_HOURS);
  const perBotMax = options.perBotMax ?? DECAY_CONFIG.PER_BOT_MAX_VISIBLE;
  const circleMax = options.circleMax ?? DECAY_CONFIG.CIRCLE_MAX_VISIBLE;

  const inWindow = items
    .map((item) => ({ item, t: Date.parse(item.publishedAt) }))
    .filter(({ t }) => Number.isFinite(t) && Math.max(0, now - t) <= base)
    .sort(newestFirst);

  const perBot = new Map<string, number>();
  const capped = inWindow.filter(({ item }) => {
    const seen = perBot.get(item.bot) ?? 0;
    perBot.set(item.bot, seen + 1);
    return seen < perBotMax;
  });

  const accel = accelFactor(
    capped.length,
    circleMax,
    options.exponent ?? DECAY_CONFIG.ACCEL_EXPONENT,
  );
  const effective = base / accel;
  const entries = capped
    .map(({ item, t }) => ({ item, decay: decayAt(t, now, effective) }))
    .filter((entry) => entry.decay.visible)
    .slice(0, circleMax);

  return {
    entries,
    inWindow: inWindow.length,
    afterBotCap: capped.length,
    accel,
    effectiveWindowMs: effective,
    baseWindowMs: base,
  };
}

/** Short age label: "now", "12m", "5h", "2d 4h". */
export function ageLabel(ageMs: number): string {
  const minutes = Math.floor(ageMs / 60000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  const rest = hours % 24;
  return rest ? `${days}d ${rest}h` : `${days}d`;
}

export function hoursLabel(ms: number): string {
  const hours = ms / HOUR_MS;
  return hours >= 10 || Number.isInteger(hours) ? `${Math.round(hours)}h` : `${hours.toFixed(1)}h`;
}
