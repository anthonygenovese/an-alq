// SPDX-License-Identifier: MIT

/** VERCEL_ENV at build time ("production", "preview", "development"), or "" locally. */
// Written out in full so Next inlines it into the client bundle at build time.
export const DEPLOY_ENV: string = process.env.NEXT_PUBLIC_DEPLOY_ENV ?? "";

export const RANGE_INTRO_SEEN_KEY = "an-alq.rangeIntroSeen";
const RANGE_INTRO_SEEN_VALUE = "1";

export const INTRO_DISCLAIMER =
  "Heads up, we know you're doing a screenshot. Just so you know, screenshots can reveal location info. Check before sharing.";

export const INTRO_SIMULATION_LINE = "Training simulation: no location is being tracked.";

/** Tune the range intro here. Milliseconds. */
export const INTRO_TIMINGS_MS = {
  wait: 2000,
  recenter: 600,
  disclaimer: 6000,
  /** A short fade to the den. The old 1.5 s near-black hold read as a crash on phones. */
  pause: 400,
  den: 5000,
  fireLight: 500,
  heatSpread: 1500,
} as const;

export const INTRO_STEPS = ["wait", "recenter", "disclaimer", "pause", "den", "live"] as const;

export type IntroStep = (typeof INTRO_STEPS)[number];

type FlagStore = {
  getItem: (key: string) => string | null;
  setItem?: (key: string, value: string) => void;
};

let memorySeen = false;

export function nextIntroStep(step: IntroStep): IntroStep {
  const index = INTRO_STEPS.indexOf(step);
  if (index < 0 || index >= INTRO_STEPS.length - 1) return "live";
  return INTRO_STEPS[index + 1] ?? "live";
}

export function introStepMs(step: IntroStep, reducedMotion: boolean): number {
  if (step === "live") return 0;
  if (step === "recenter" && reducedMotion) return 0;
  if (step === "wait") return INTRO_TIMINGS_MS.wait;
  if (step === "recenter") return INTRO_TIMINGS_MS.recenter;
  if (step === "disclaimer") return INTRO_TIMINGS_MS.disclaimer;
  if (step === "pause") return INTRO_TIMINGS_MS.pause;
  return INTRO_TIMINGS_MS.den;
}

/**
 * The intro never gates the spectrogram. Every beat, including the den, leaves the
 * canvas drawing. Holding it left a blank default bitmap until the sequence ended.
 */
export function waterfallHeld(step: IntroStep): boolean {
  // The beat is accepted so callers can ask per step. None of them stop the canvas.
  void step;
  return false;
}

/**
 * First visit, a later visit, and `?intro=1` all draw. The intro may overlay the
 * page, but it does not stop the waterfall.
 */
export function rangeWaterfallHeld(input: { seen: boolean; replay: boolean }): boolean {
  void input.seen;
  void input.replay;
  return false;
}

export function shouldPlayIntro(seen: boolean, replay: boolean): boolean {
  return replay || !seen;
}

/**
 * `?intro=1` forces a replay on previews and in dev. It never deletes the stored flag.
 * Ignored on production: `deployEnv` is VERCEL_ENV inlined at build time (see
 * next.config.ts, NEXT_PUBLIC_DEPLOY_ENV), so only a production deployment says "production".
 */
export function introReplayRequested(search: string, deployEnv: string = DEPLOY_ENV): boolean {
  if (deployEnv === "production") return false;
  const query = search.startsWith("?") ? search.slice(1) : search;
  return new URLSearchParams(query).get("intro") === "1";
}

export function readIntroSeen(
  stores: ReadonlyArray<FlagStore | null | undefined>,
  memory = memorySeen,
): boolean {
  for (const store of stores) {
    if (!store) continue;
    try {
      if (store.getItem(RANGE_INTRO_SEEN_KEY) === RANGE_INTRO_SEEN_VALUE) return true;
    } catch {
      continue;
    }
  }
  return memory;
}

export function writeIntroSeen(stores: ReadonlyArray<FlagStore | null | undefined>): boolean {
  for (const store of stores) {
    if (!store?.setItem) continue;
    try {
      store.setItem(RANGE_INTRO_SEEN_KEY, RANGE_INTRO_SEEN_VALUE);
      if (store.getItem(RANGE_INTRO_SEEN_KEY) === RANGE_INTRO_SEEN_VALUE) return true;
    } catch {
      continue;
    }
  }
  return false;
}

function browserStore(name: "localStorage" | "sessionStorage"): FlagStore | null {
  try {
    if (typeof window === "undefined") return null;
    const store = window[name];
    if (!store) return null;
    return store;
  } catch {
    return null;
  }
}

export function rangeIntroSeen(): boolean {
  return readIntroSeen([browserStore("localStorage"), browserStore("sessionStorage")]);
}

export function markRangeIntroSeen(): void {
  memorySeen = true;
  writeIntroSeen([browserStore("localStorage"), browserStore("sessionStorage")]);
}

/**
 * The re-center beat scrolls only when the waterfall is not fully on screen, and never on a
 * touch device (pointer: coarse), where a scripted scroll fights the reader's finger.
 */
export function shouldRecenter(input: {
  coarsePointer: boolean;
  viewportHeight: number;
  elementTop: number;
  elementHeight: number;
}): boolean {
  if (input.coarsePointer) return false;
  const bottom = input.elementTop + input.elementHeight;
  return input.elementTop < 0 || bottom > input.viewportHeight;
}

export function centerScrollTop(
  scrollTop: number,
  viewportHeight: number,
  elementTop: number,
  elementHeight: number,
): number {
  const target = scrollTop + elementTop + elementHeight / 2 - viewportHeight / 2;
  return Math.max(0, Math.round(target));
}

/** Static flame and tint when motion is reduced, or the WebView should skip filters. */
export function plainHeat(input: {
  reducedMotion: boolean;
  instagram: boolean;
  deviceMemory?: number;
}): boolean {
  if (input.reducedMotion || input.instagram) return true;
  if (typeof input.deviceMemory === "number" && input.deviceMemory > 0 && input.deviceMemory <= 2) {
    return true;
  }
  return false;
}
