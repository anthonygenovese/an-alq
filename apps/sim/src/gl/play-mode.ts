// SPDX-License-Identifier: MIT

/**
 * Developer option for how the synthetic waterfall animates.
 *
 * - `loop`: scroll continuously (the default, unchanged for users).
 * - `start`: still frame and a Start button; a 3-2-1 countdown, then one pass, then the final
 *   frame stays. `trigger` is accepted as an alias.
 * - `once`: one pass per round, then the final frame stays; Replay runs the countdown again.
 * - `inview`: one pass when the waterfall is about half in view; the final frame stays. Tap the
 *   canvas, or leave the page and come back, to replay.
 * - `hold`: press and hold the canvas (or hold Space) to scroll; release pauses and keeps it.
 *
 * Set it with `?waterfall=loop|start|once|inview|hold`. The URL value is saved to localStorage under
 * `an-alq.dev.waterfall` so it sticks across pages; `?waterfall=reset` clears it.
 */
export type WaterfallPlayMode = "loop" | "start" | "once" | "inview" | "hold";

export const WATERFALL_MODE_PARAM = "waterfall";
export const WATERFALL_MODE_STORAGE_KEY = "an-alq.dev.waterfall";
export const WATERFALL_MODES: readonly WaterfallPlayMode[] = [
  "loop",
  "start",
  "once",
  "inview",
  "hold",
];

const ALIASES: Readonly<Record<string, WaterfallPlayMode>> = { trigger: "start" };

/** Seconds counted down before a Start or Replay pass. */
export const COUNTDOWN_FROM = 3;
export const COUNTDOWN_STEP_MS = 1000;

export function parseWaterfallMode(value: string | null | undefined): WaterfallPlayMode | null {
  if (typeof value !== "string") return null;
  const v = value.trim().toLowerCase();
  if ((WATERFALL_MODES as readonly string[]).includes(v)) return v as WaterfallPlayMode;
  return ALIASES[v] ?? null;
}

export interface WaterfallModeInputs {
  /** Raw `?waterfall=` value, if any. */
  param?: string | null;
  /** Raw stored value, if any. */
  stored?: string | null;
  /** The user asked for reduced motion. */
  reducedMotion?: boolean;
}

export interface WaterfallModeResolution {
  mode: WaterfallPlayMode;
  source: "param" | "stored" | "reduced-motion" | "default";
  /** What to write to storage: a mode to save, null to clear, undefined to leave it alone. */
  persist?: WaterfallPlayMode | null;
}

/**
 * URL beats storage, storage beats the default. Without an explicit choice, reduced motion
 * plays one pass and stops instead of looping. Everyone else keeps today's loop.
 */
export function resolveWaterfallMode(inputs: WaterfallModeInputs): WaterfallModeResolution {
  const raw = inputs.param?.trim().toLowerCase();
  if (raw === "reset" || raw === "default") {
    return { ...fallback(inputs.reducedMotion), persist: null };
  }
  const fromParam = parseWaterfallMode(inputs.param);
  if (fromParam) return { mode: fromParam, source: "param", persist: fromParam };
  const fromStore = parseWaterfallMode(inputs.stored);
  if (fromStore) return { mode: fromStore, source: "stored" };
  return fallback(inputs.reducedMotion);
}

function fallback(reducedMotion: boolean | undefined): WaterfallModeResolution {
  return reducedMotion
    ? { mode: "once", source: "reduced-motion" }
    : { mode: "loop", source: "default" };
}

/** Browser wrapper: reads the URL, storage and media query, and persists a URL choice. */
export function readWaterfallMode(): WaterfallModeResolution {
  if (typeof window === "undefined") return { mode: "loop", source: "default" };
  const param = attempt(
    () => new URLSearchParams(window.location?.search ?? "").get(WATERFALL_MODE_PARAM),
    null,
  );
  const stored = attempt(
    () => window.localStorage?.getItem(WATERFALL_MODE_STORAGE_KEY) ?? null,
    null,
  );
  const reducedMotion = attempt(
    () =>
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    false,
  );
  const resolved = resolveWaterfallMode({ param, stored, reducedMotion });
  if (resolved.persist !== undefined) {
    try {
      if (resolved.persist === null) window.localStorage?.removeItem(WATERFALL_MODE_STORAGE_KEY);
      else window.localStorage?.setItem(WATERFALL_MODE_STORAGE_KEY, resolved.persist);
    } catch {
      // Storage can be blocked in in-app browsers. The URL choice still applies to this page.
    }
  }
  return resolved;
}

function attempt<T>(read: () => T, fallbackValue: T): T {
  try {
    return read();
  } catch {
    return fallbackValue;
  }
}
