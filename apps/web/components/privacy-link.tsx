// SPDX-License-Identifier: MIT
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  PRIVACY_HIDE_BEYOND_PX,
  PRIVACY_SHOW_WITHIN_PX,
  bottomRootMargin,
  isPinnedRoute,
  nextPrivacyVisibility,
  pulseAllowed,
} from "../lib/privacy-reveal";

const BUMP: Keyframe[] = [
  { transform: "scale(0.85)" },
  { transform: "scale(1.08)", offset: 0.6 },
  { transform: "scale(1)" },
];

function reducedMotion(): boolean {
  try {
    return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  } catch {
    return false;
  }
}

/**
 * The one privacy link on every page, floated above in-app browser chrome (X's URL pill and
 * post card). On HOME, the locked business-card screen, it is pinned in place and a thumb drag
 * replays its bump. On every other route a 1px sentinel at the end of the page reveals it in a
 * narrow window at the very bottom, through IntersectionObserver. No scroll listener.
 */
export function PrivacyLink() {
  const pathname = usePathname();
  const pinned = isPinnedRoute(pathname);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const linkRef = useRef<HTMLAnchorElement>(null);
  const [revealed, setRevealed] = useState(false);
  // Only play the quick exit after the link has actually been shown, so it never flashes on load.
  const [hasShown, setHasShown] = useState(false);
  const revealedRef = useRef(false);

  useEffect(() => {
    if (pinned) return;
    const sentinel = sentinelRef.current;
    if (!sentinel) return;
    if (typeof IntersectionObserver !== "function") {
      setRevealed(true);
      return;
    }
    const watch = (band: "show" | "hide", px: number) =>
      new IntersectionObserver(
        (entries) => {
          const entry = entries[entries.length - 1];
          if (!entry) return;
          const next = nextPrivacyVisibility(revealedRef.current, {
            band,
            intersecting: entry.isIntersecting,
          });
          if (next === revealedRef.current) return;
          revealedRef.current = next;
          setRevealed(next);
          if (next) setHasShown(true);
        },
        { rootMargin: bottomRootMargin(px), threshold: 0 },
      );
    const show = watch("show", PRIVACY_SHOW_WITHIN_PX);
    const hide = watch("hide", PRIVACY_HIDE_BEYOND_PX);
    show.observe(sentinel);
    hide.observe(sentinel);
    return () => {
      show.disconnect();
      hide.disconnect();
      revealedRef.current = false;
      setRevealed(false);
      setHasShown(false);
    };
  }, [pinned, pathname]);

  // HOME does not scroll, so a nudge or drag replays the bump to show the link is pinned there.
  // Passive listeners only: taps and the drag itself are never prevented.
  useEffect(() => {
    if (!pinned) return;
    let last: number | null = null;
    const pulse = () => {
      const link = linkRef.current;
      if (!link || typeof link.animate !== "function" || reducedMotion()) return;
      const now = performance.now();
      if (!pulseAllowed(now, last)) return;
      last = now;
      link.animate(BUMP, { duration: 360, easing: "cubic-bezier(0.34, 1.56, 0.64, 1)" });
    };
    const options: AddEventListenerOptions = { passive: true };
    window.addEventListener("touchmove", pulse, options);
    window.addEventListener("wheel", pulse, options);
    return () => {
      window.removeEventListener("touchmove", pulse, options);
      window.removeEventListener("wheel", pulse, options);
    };
  }, [pinned]);

  const shown = pinned || revealed;
  const leaving = !shown && hasShown;
  const className = [
    "privacy-float",
    pinned ? "is-pinned" : "",
    shown ? "is-shown" : "",
    leaving ? "is-leaving" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <>
      {pinned ? null : (
        <>
          <div className="privacy-spacer" aria-hidden="true" />
          <div ref={sentinelRef} className="privacy-sentinel" aria-hidden="true" />
        </>
      )}
      <Link
        ref={linkRef}
        href="/privacy"
        className={className}
        aria-label="Privacy"
        data-privacy-link=""
      >
        <span className="privacy-flag" aria-hidden="true">
          🇺🇸
        </span>
        <span>Privacy</span>
      </Link>
    </>
  );
}
