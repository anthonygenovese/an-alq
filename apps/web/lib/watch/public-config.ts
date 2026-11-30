// SPDX-License-Identifier: MIT
/**
 * Public vs owner rendering for watch cards. One flag, one gate. No imports, so the logic is
 * testable on its own; lib/watch/public-view.ts wires it to the data and the transform.
 */

/** When true, the public site shows cards through the personality-stripping transform. */
export const PUBLIC_STRIP_PERSONALITIES = true;

/**
 * When true, RELAY shows the event calendar panel and date badges on matching cards. When
 * false, both are removed entirely (no events are even derived).
 */
export const SHOW_EVENT_CALENDAR = true;

export type DeployEnv = { VERCEL_ENV?: string | undefined; NODE_ENV?: string | undefined };

/**
 * The owner view (names intact) is an allowlist: only Vercel preview builds (which sit behind
 * Vercel Authentication) and local `next dev`. Production, and anything unknown, says no.
 */
export function ownerViewAllowed(env: DeployEnv): boolean {
  if (env.VERCEL_ENV === "production") return false;
  return env.VERCEL_ENV === "preview" || env.NODE_ENV === "development";
}

export type CardView = "public" | "owner";

/**
 * Which cards a page renders. The owner view returns the raw cards only when the gate allows
 * it; every other case gets the public rendering, which is stripped whenever `strip` is true,
 * whatever the URL asked for.
 */
export function cardsForView<T>(
  cards: readonly T[],
  options: { view: CardView; env: DeployEnv; strip?: boolean },
  transform: (cards: readonly T[]) => T[],
): T[] {
  if (options.view === "owner" && ownerViewAllowed(options.env)) return [...cards];
  return (options.strip ?? PUBLIC_STRIP_PERSONALITIES) ? transform(cards) : [...cards];
}
