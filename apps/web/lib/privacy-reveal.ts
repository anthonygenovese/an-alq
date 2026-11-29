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

/** HOME is locked; a thumb drag peeks the edge tab at most this often. */
export const PRIVACY_PULSE_THROTTLE_MS = 600;

/** True when enough time has passed since the last pulse to play another. */
export function pulseAllowed(now: number, lastPulse: number | null): boolean {
  return lastPulse === null || now - lastPulse >= PRIVACY_PULSE_THROTTLE_MS;
}

/** The locked, non-scrolling business-card screen. */
export function isPinnedRoute(pathname: string | null | undefined): boolean {
  return pathname === "/";
}

/** Gap between the HOME tab and the theme toggle, the disclaimer, or X's chrome. */
export const PRIVACY_TAB_GAP_PX = 16;
/** Matches `--privacy-lift` on phones: keep the tab fully above a 150px+ simulated bar. */
export const PRIVACY_TAB_CHROME_RESERVE_PX = 168;
/** Desktop lift, matching the 768px `--privacy-lift`. */
export const PRIVACY_TAB_CHROME_RESERVE_DESKTOP_PX = 32;

export type HomeTabLayout = {
  viewportHeight: number;
  tabHeight: number;
  toggleBottom: number | null;
  footerTop: number | null;
  chromeReserve?: number;
  gap?: number;
};

/**
 * Vertical position of the HOME edge tab. Prefers the band between the theme toggle and the
 * disclaimer, just above the footer when that fits. If that gap is too tight, it sits as low
 * as it can while staying above X's chrome reserve, still below the toggle when possible.
 */
export function homeTabTop(layout: HomeTabLayout): number {
  const gap = layout.gap ?? PRIVACY_TAB_GAP_PX;
  const reserve = layout.chromeReserve ?? PRIVACY_TAB_CHROME_RESERVE_PX;
  const tabHeight = Math.max(0, layout.tabHeight);
  const minTop = (layout.toggleBottom ?? 0) + gap;
  const maxTop = layout.viewportHeight - reserve - tabHeight;
  const aboveFooter = layout.footerTop != null ? layout.footerTop - gap - tabHeight : null;
  // Prefer just above the footer. If that would overlap the toggle, clamp down to minTop
  // (still above X's chrome). Only give up and sit at maxTop when the safe band is inverted.
  const preferred = aboveFooter != null ? aboveFooter : maxTop;
  if (maxTop < minTop) return Math.round(maxTop);
  return Math.round(Math.min(Math.max(preferred, minTop), maxTop));
}

/** Chrome reserve used for HOME tab placement, matching the CSS lift at this viewport. */
export function homeTabChromeReserve(width: number): number {
  return width >= 768 ? PRIVACY_TAB_CHROME_RESERVE_DESKTOP_PX : PRIVACY_TAB_CHROME_RESERVE_PX;
}

/** RELAY keeps the privacy link in document flow, below the last card. */
export function isRelayRoute(pathname: string | null | undefined): boolean {
  return pathname === "/relay";
}

/**
 * A node detail view opened from the map (or a range/tiers entry) is `/range?node=…`.
 * Plain `/range` is not a node view.
 */
export function isNodeRoute(
  pathname: string | null | undefined,
  nodeId: string | null | undefined,
): boolean {
  return pathname === "/range" && typeof nodeId === "string" && nodeId.length > 0;
}
