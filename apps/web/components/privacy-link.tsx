// SPDX-License-Identifier: MIT
"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState, type Ref } from "react";
import {
  PRIVACY_HIDE_BEYOND_PX,
  PRIVACY_SHOW_WITHIN_PX,
  bottomRootMargin,
  homeTabChromeReserve,
  homeTabTop,
  isNodeRoute,
  isPinnedRoute,
  isRelayRoute,
  nextPrivacyVisibility,
  pulseAllowed,
} from "../lib/privacy-reveal";

/** HOME edge tab: tucked a few pixels, then peeks out on a thumb drag. */
const TAB_PEEK: Keyframe[] = [
  { transform: "translateX(6px)" },
  { transform: "translateX(-8px)", offset: 0.45 },
  { transform: "translateX(6px)" },
];

const PULSE_EASING = "cubic-bezier(0.34, 1.56, 0.64, 1)";

function reducedMotion(): boolean {
  try {
    return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  } catch {
    return false;
  }
}

function placeHomeTab(link: HTMLAnchorElement): void {
  const toggle = document.querySelector(".theme-toggle");
  const footer = document.querySelector(".lv-foot");
  const top = homeTabTop({
    viewportHeight: window.innerHeight,
    tabHeight: link.getBoundingClientRect().height,
    toggleBottom: toggle?.getBoundingClientRect().bottom ?? null,
    footerTop: footer?.getBoundingClientRect().top ?? null,
    chromeReserve: homeTabChromeReserve(window.innerWidth),
  });
  link.style.top = `${top}px`;
}

function PrivacyAnchor({
  className,
  linkRef,
  variant,
}: {
  className: string;
  linkRef?: Ref<HTMLAnchorElement>;
  variant: "pinned" | "float" | "inline" | "node";
}) {
  return (
    <Link
      ref={linkRef}
      href="/privacy"
      className={className}
      aria-label="Privacy"
      data-privacy-link=""
      data-privacy-variant={variant}
    >
      <span className="privacy-flag" aria-hidden="true">
        🇺🇸
      </span>
      <span className="privacy-word">Privacy</span>
    </Link>
  );
}

/**
 * The one privacy link on every page. On HOME, the locked business-card screen, it is a slim
 * vertical tab on the right edge, mid-low, and a thumb drag peeks it out. On RELAY it sits in
 * document flow below the last card. On a node detail view (`/range?node=`) it lands in the
 * current viewport after a crawl. On every other scrolling route a 1px sentinel at the end of
 * the page reveals the floating bottom link in a narrow window, through IntersectionObserver,
 * clear of in-app browser chrome. No scroll listener.
 */
function PrivacyLinkInner() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const pinned = isPinnedRoute(pathname);
  const inline = isRelayRoute(pathname);
  const node = isNodeRoute(pathname, searchParams.get("node"));
  const sentinelRef = useRef<HTMLDivElement>(null);
  const linkRef = useRef<HTMLAnchorElement>(null);
  const [revealed, setRevealed] = useState(false);
  // Only play the quick exit after the link has actually been shown, so it never flashes on load.
  const [hasShown, setHasShown] = useState(false);
  const revealedRef = useRef(false);

  useEffect(() => {
    if (pinned || inline || node) return;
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
  }, [pinned, inline, node, pathname]);

  // RELAY: the in-flow link plays its entrance once, the first time it scrolls into view, and
  // then stays. It never hides.
  useEffect(() => {
    if (!inline) return;
    const link = linkRef.current;
    if (!link) return;
    if (typeof IntersectionObserver !== "function") {
      setRevealed(true);
      setHasShown(true);
      return;
    }
    const watch = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1];
        if (!entry?.isIntersecting) return;
        setRevealed(true);
        setHasShown(true);
        watch.disconnect();
      },
      { threshold: 0.35 },
    );
    watch.observe(link);
    return () => {
      watch.disconnect();
      setRevealed(false);
      setHasShown(false);
    };
  }, [inline, pathname]);

  // Node detail: once the user has scrolled down, land the link in the current viewport.
  // Hide it again only if they return to the very top. Observes the site nav, not a scroll
  // listener, and is idle on every other route.
  useEffect(() => {
    if (!node) return;
    const nav = document.querySelector(".nav");
    if (!nav) {
      setRevealed(true);
      setHasShown(true);
      return;
    }
    if (typeof IntersectionObserver !== "function") {
      setRevealed(true);
      setHasShown(true);
      return;
    }
    const watch = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1];
        if (!entry) return;
        const next = !entry.isIntersecting;
        if (next === revealedRef.current) return;
        revealedRef.current = next;
        setRevealed(next);
        if (next) setHasShown(true);
      },
      { rootMargin: "-40px 0px 0px 0px", threshold: 0 },
    );
    watch.observe(nav);
    return () => {
      watch.disconnect();
      revealedRef.current = false;
      setRevealed(false);
      setHasShown(false);
    };
  }, [node, pathname]);

  // HOME does not scroll, so a nudge or drag peeks the edge tab to show it is pinned there.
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
      link.animate(TAB_PEEK, { duration: 420, easing: PULSE_EASING });
    };
    const options: AddEventListenerOptions = { passive: true };
    window.addEventListener("touchmove", pulse, options);
    window.addEventListener("wheel", pulse, options);
    return () => {
      window.removeEventListener("touchmove", pulse, options);
      window.removeEventListener("wheel", pulse, options);
    };
  }, [pinned]);

  // Sit mid-low on the right, in the gap between the theme toggle and the disclaimer when
  // that fits, always clear of X's bottom chrome.
  useEffect(() => {
    const link = linkRef.current;
    if (!pinned) {
      if (link) link.style.top = "";
      return;
    }
    if (!link) return;
    const place = () => placeHomeTab(link);
    place();
    const frame = window.requestAnimationFrame(place);
    const timer = window.setTimeout(place, 280);
    window.addEventListener("resize", place);
    window.visualViewport?.addEventListener("resize", place);
    const toggle = document.querySelector(".theme-toggle");
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(place) : null;
    if (toggle && observer) observer.observe(toggle);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      window.removeEventListener("resize", place);
      window.visualViewport?.removeEventListener("resize", place);
      observer?.disconnect();
    };
  }, [pinned]);

  const variant = pinned ? "pinned" : inline ? "inline" : node ? "node" : "float";
  const shown = pinned || revealed;
  const leaving = !shown && hasShown && !inline;
  const className = [
    "privacy-float",
    pinned ? "is-pinned" : "",
    inline ? "is-inline" : "",
    node ? "is-node" : "",
    shown ? "is-shown" : "",
    leaving ? "is-leaving" : "",
  ]
    .filter(Boolean)
    .join(" ");

  if (pinned) {
    return <PrivacyAnchor className={className} linkRef={linkRef} variant="pinned" />;
  }

  if (inline) {
    return (
      <div className="privacy-inline-slot">
        <PrivacyAnchor className={className} linkRef={linkRef} variant="inline" />
      </div>
    );
  }

  return (
    <>
      {node ? null : (
        <>
          <div className="privacy-spacer" aria-hidden="true" />
          <div ref={sentinelRef} className="privacy-sentinel" aria-hidden="true" />
        </>
      )}
      <PrivacyAnchor className={className} linkRef={linkRef} variant={variant} />
    </>
  );
}

function HomeTabFallback() {
  const pathname = usePathname();
  if (!isPinnedRoute(pathname)) return null;
  return <PrivacyAnchor className="privacy-float is-pinned is-shown" variant="pinned" />;
}

export function PrivacyLink() {
  return (
    <Suspense fallback={<HomeTabFallback />}>
      <PrivacyLinkInner />
    </Suspense>
  );
}
