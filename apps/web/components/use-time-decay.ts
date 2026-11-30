// SPDX-License-Identifier: MIT
"use client";

import { useEffect, useMemo, useState } from "react";
import { DECAY_CONFIG, liveCircle, type CircleResult, type Decayable } from "../lib/time-decay";

/**
 * Wall clock for decaying cards. Null until mounted (so static HTML never bakes in the build
 * clock), then ticks about once a minute and when the tab becomes visible again.
 */
export function useDecayClock(tickMs: number = DECAY_CONFIG.TICK_MS): number | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const update = () => setNow(Date.now());
    update();
    const timer = window.setInterval(update, tickMs);
    const onVisible = () => {
      if (document.visibilityState === "visible") update();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [tickMs]);
  return now;
}

/** The shared hook: RELAY and FEED both get their decay states from here. */
export function useTimeDecay<T extends Decayable>(
  items: readonly T[],
  windowHours: number = DECAY_CONFIG.WINDOW_HOURS,
): { now: number | null; circle: CircleResult<T> | null } {
  const now = useDecayClock();
  const circle = useMemo(
    () => (now === null ? null : liveCircle(items, now, { windowHours })),
    [items, now, windowHours],
  );
  return { now, circle };
}
