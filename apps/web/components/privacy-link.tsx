// SPDX-License-Identifier: MIT
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  PRIVACY_HIDE_BEYOND_PX,
  PRIVACY_SHOW_WITHIN_PX,
  bottomRootMargin,
  nextPrivacyVisibility,
  privacyPlacement,
} from "../lib/privacy-reveal";

/**
 * The floating privacy link on every route except HOME. A 1px sentinel at the end of the page
 * reveals it in a narrow window, through IntersectionObserver, clear of in-app browser chrome.
 * No scroll listener. HOME renders <HomePrivacyLink /> in normal flow instead, so nothing here
 * measures the theme toggle or carries a position across client-side navigation.
 */
export function PrivacyLink() {
  const pathname = usePathname();
  const inline = privacyPlacement(pathname) === "inline";
  const sentinelRef = useRef<HTMLDivElement>(null);
  const [revealed, setRevealed] = useState(false);
  // Only play the quick exit after the link has actually been shown, so it never flashes on load.
  const [hasShown, setHasShown] = useState(false);
  const revealedRef = useRef(false);

  useEffect(() => {
    if (inline) return;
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
  }, [inline, pathname]);

  if (inline) return null;

  const shown = revealed;
  const leaving = !shown && hasShown;
  const className = ["privacy-float", shown ? "is-shown" : "", leaving ? "is-leaving" : ""]
    .filter(Boolean)
    .join(" ");

  return (
    <>
      <div className="privacy-spacer" aria-hidden="true" />
      <div ref={sentinelRef} className="privacy-sentinel" aria-hidden="true" />
      <Link href="/privacy" className={className} aria-label="Privacy" data-privacy-link="">
        <span className="privacy-flag" aria-hidden="true">
          🇺🇸
        </span>
        <span className="privacy-word">Privacy</span>
      </Link>
    </>
  );
}

/**
 * HOME's privacy link: an ordinary inline link at the end of the hero spectrum block, in normal
 * flow. Its position comes from the page layout alone, so it is identical on a fresh load,
 * after visiting a node, and after any number of theme toggles.
 */
export function HomePrivacyLink() {
  return (
    <Link href="/privacy" className="privacy-inline" aria-label="Privacy" data-privacy-inline="">
      <span className="privacy-flag" aria-hidden="true">
        🇺🇸
      </span>
      <span className="privacy-word">Privacy</span>
    </Link>
  );
}
