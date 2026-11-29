// SPDX-License-Identifier: MIT

/** The link appears once the end of the page is within this many px of the viewport bottom. */
export const PRIVACY_SHOW_WITHIN_PX = 40;
/** It hides again only after the end of the page is more than this many px below the viewport. */
export const PRIVACY_HIDE_BEYOND_PX = 60;

/** rootMargin that extends the viewport downward by `px`, so a sentinel `px` below it still counts. */
export function bottomRootMargin(px: number): string {
  return `0px 0px ${Math.max(0, Math.round(px))}px 0px`;
}

export type RevealSignal = { band: "show" | "hide"; intersecting: boolean };

/**
 * Hysteresis between the two observer bands. The show band only turns the link on and the
 * hide band only turns it off, so between 40px and 60px from the end it keeps its last state
 * and does not flicker at a single threshold.
 */
export function nextPrivacyVisibility(current: boolean, signal: RevealSignal): boolean {
  if (signal.band === "show") return signal.intersecting ? true : current;
  return signal.intersecting ? current : false;
}

/** HOME is a locked business-card screen and has no floating privacy control. */
export function isHomeRoute(pathname: string | null | undefined): boolean {
  return pathname === "/";
}
