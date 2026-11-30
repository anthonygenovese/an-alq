// SPDX-License-Identifier: MIT
"use client";

import { useEffect, useState } from "react";
import { isInstagramWebView } from "../lib/webview";
import {
  INTRO_DISCLAIMER,
  INTRO_SIMULATION_LINE,
  INTRO_TIMINGS_MS,
  centerScrollTop,
  shouldRecenter,
  introStepMs,
  markRangeIntroSeen,
  nextIntroStep,
  plainHeat,
  type IntroStep,
} from "../lib/range-intro";
import "./range-intro.css";

export function RangeIntro({ onLive }: { onLive: () => void }) {
  const [step, setStep] = useState<IntroStep>("wait");
  const [reduced] = useState(() => {
    try {
      return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch {
      return false;
    }
  });
  const [plain] = useState(() => {
    const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
    const instagram = isInstagramWebView(navigator.userAgent || "");
    return plainHeat({ reducedMotion: reduced, instagram, deviceMemory: memory });
  });

  // Mark the intro seen as soon as it starts, so a reload or tab switch mid-intro never
  // replays it.
  useEffect(() => {
    markRangeIntroSeen();
  }, []);

  useEffect(() => {
    if (step === "live") {
      onLive();
      return;
    }
    let cancelScroll = () => {};
    if (step === "recenter") cancelScroll = recenterWaterfall(introStepMs(step, reduced));
    const timer = window.setTimeout(
      () => setStep((current) => nextIntroStep(current)),
      introStepMs(step, reduced),
    );
    return () => {
      window.clearTimeout(timer);
      cancelScroll();
    };
  }, [step, reduced, onLive]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setStep("live");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const finish = () => setStep("live");

  return (
    <div className={reduced ? "range-intro is-reduced" : "range-intro"}>
      <button type="button" className="range-intro-skip" onClick={finish}>
        Skip intro
      </button>
      {step === "disclaimer" ? (
        <section className="range-intro-card" aria-live="polite">
          <p className="range-intro-tag">SIMULATION</p>
          <p className="range-intro-copy">{INTRO_DISCLAIMER}</p>
          <p className="range-intro-line">{INTRO_SIMULATION_LINE}</p>
          <button type="button" onClick={() => setStep("pause")}>
            Got it
          </button>
        </section>
      ) : null}
      {step === "pause" ? <div className="range-intro-pause" aria-hidden="true" /> : null}
      {step === "den" ? <DenScene plain={plain} /> : null}
    </div>
  );
}

function isCoarsePointer(): boolean {
  try {
    return window.matchMedia("(pointer: coarse)").matches;
  } catch {
    return false;
  }
}

function recenterWaterfall(ms: number): () => void {
  const canvas = document.querySelector("[data-range-waterfall]");
  if (!(canvas instanceof HTMLElement)) return () => {};
  const rect = canvas.getBoundingClientRect();
  const coarsePointer = isCoarsePointer();
  if (
    !shouldRecenter({
      coarsePointer,
      viewportHeight: window.innerHeight,
      elementTop: rect.top,
      elementHeight: rect.height,
    })
  ) {
    return () => {};
  }
  const from = window.scrollY;
  const to = centerScrollTop(from, window.innerHeight, rect.top, rect.height);
  if (ms <= 0) {
    window.scrollTo(0, to);
    return () => {};
  }
  const start = performance.now();
  let frame = 0;
  const tick = (now: number) => {
    const t = Math.min(1, (now - start) / ms);
    const eased = t * t * (3 - 2 * t);
    window.scrollTo(0, from + (to - from) * eased);
    if (t < 1) frame = window.requestAnimationFrame(tick);
  };
  frame = window.requestAnimationFrame(tick);
  return () => window.cancelAnimationFrame(frame);
}

function DenScene({ plain }: { plain: boolean }) {
  return (
    <div
      className={plain ? "range-den is-plain-heat" : "range-den"}
      style={{ animationDuration: `${INTRO_TIMINGS_MS.den}ms` }}
      aria-hidden="true"
    >
      <svg className="range-den-art" viewBox="0 0 640 360">
        <rect className="den-wall" x="0" y="0" width="640" height="360" />
        <rect className="den-window" x="430" y="36" width="150" height="110" />
        <rect className="den-pane" x="502" y="36" width="6" height="110" />
        <rect className="den-pane" x="430" y="88" width="150" height="6" />
        <ellipse className="den-rug" cx="250" cy="300" rx="150" ry="28" />
        <rect className="den-couch" x="70" y="188" width="250" height="78" rx="16" />
        <rect className="den-couch-back" x="70" y="160" width="250" height="36" rx="12" />
        <rect className="den-arm" x="58" y="176" width="22" height="90" rx="8" />
        <rect className="den-arm" x="310" y="176" width="22" height="90" rx="8" />
        <rect className="den-lamp" x="360" y="150" width="8" height="90" />
        <ellipse className="den-shade" cx="364" cy="142" rx="28" ry="14" />
        <rect className="den-screen" x="148" y="78" width="96" height="58" rx="4" />
        <rect className="den-bar" x="160" y="96" width="8" height="28" />
        <rect className="den-bar den-bar-2" x="176" y="88" width="8" height="36" />
        <rect className="den-bar den-bar-3" x="192" y="104" width="8" height="20" />
        <rect className="den-bar den-bar-4" x="208" y="80" width="8" height="44" />
        <g className="den-fire">
          <rect className="den-hearth" x="400" y="250" width="160" height="70" />
          <rect className="den-mantel" x="384" y="236" width="192" height="16" />
          <path
            className="den-flame den-flame-a"
            d="M452 250c8-28 28-36 18-62 20 16 28 40 10 62z"
          />
          <path className="den-flame den-flame-b" d="M486 250c6-22 22-30 14-52 16 14 22 32 8 52z" />
          <path className="den-flame den-flame-c" d="M520 250c8-24 26-32 16-56 18 16 26 36 8 56z" />
        </g>
        {plain ? null : (
          <>
            <defs>
              <filter id="range-heat-shimmer" x="-20%" y="-20%" width="140%" height="140%">
                <feTurbulence
                  type="fractalNoise"
                  baseFrequency="0.85"
                  numOctaves="2"
                  seed="4"
                  result="noise"
                />
                <feDisplacementMap in="SourceGraphic" in2="noise" scale="2" />
              </filter>
            </defs>
            <g className="den-shimmer" filter="url(#range-heat-shimmer)">
              <rect x="448" y="176" width="72" height="48" />
            </g>
          </>
        )}
      </svg>
      <div
        className="range-heat"
        style={{
          animationDuration: `${INTRO_TIMINGS_MS.heatSpread}ms`,
          animationDelay: `${INTRO_TIMINGS_MS.fireLight}ms`,
        }}
      />
    </div>
  );
}
