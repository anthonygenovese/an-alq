// SPDX-License-Identifier: MIT
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  INTRO_STEPS,
  INTRO_TIMINGS_MS,
  centerScrollTop,
  introReplayRequested,
  introStepMs,
  nextIntroStep,
  plainHeat,
  rangeWaterfallHeld,
  readIntroSeen,
  shouldPlayIntro,
  shouldRecenter,
  waterfallHeld,
  writeIntroSeen,
  type IntroStep,
} from "../lib/range-intro.ts";

test("the intro walks wait, recenter, disclaimer, pause, den, then live", () => {
  const seen: IntroStep[] = ["wait"];
  while (seen[seen.length - 1] !== "live") {
    seen.push(nextIntroStep(seen[seen.length - 1] ?? "live"));
  }
  assert.deepEqual(seen, [...INTRO_STEPS]);
  for (const step of INTRO_STEPS) assert.equal(waterfallHeld(step), false);
});

test("the waterfall draws on a first visit, a repeat visit, and ?intro=1", () => {
  assert.equal(rangeWaterfallHeld({ seen: false, replay: false }), false);
  assert.equal(rangeWaterfallHeld({ seen: true, replay: false }), false);
  assert.equal(rangeWaterfallHeld({ seen: false, replay: true }), false);
  assert.equal(rangeWaterfallHeld({ seen: true, replay: true }), false);
});

test("timings match the brief, and reduced motion cuts the scroll", () => {
  assert.equal(INTRO_TIMINGS_MS.wait, 2000);
  assert.equal(INTRO_TIMINGS_MS.recenter, 600);
  assert.equal(INTRO_TIMINGS_MS.disclaimer, 6000);
  assert.equal(INTRO_TIMINGS_MS.pause, 400);
  assert.equal(INTRO_TIMINGS_MS.den, 5000);
  assert.equal(introStepMs("recenter", false), 600);
  assert.equal(introStepMs("recenter", true), 0);
  assert.equal(introStepMs("den", true), 5000);
});

test("first visit plays, a seen flag skips, and ?intro=1 replays without being required to clear it", () => {
  assert.equal(shouldPlayIntro(false, false), true);
  assert.equal(shouldPlayIntro(true, false), false);
  assert.equal(shouldPlayIntro(true, true), true);
  assert.equal(introReplayRequested("?intro=1"), true);
  assert.equal(introReplayRequested("?intro=0"), false);
  assert.equal(introReplayRequested(""), false);
});

test("?intro=1 is ignored on production, honored on previews and in dev", () => {
  assert.equal(introReplayRequested("?intro=1", "production"), false);
  assert.equal(introReplayRequested("?intro=1", "preview"), true);
  assert.equal(introReplayRequested("?intro=1", "development"), true);
  assert.equal(introReplayRequested("?intro=1", ""), true);
});

test("the re-center scroll is skipped on touch, and when the waterfall is already on screen", () => {
  const onScreen = { viewportHeight: 844, elementTop: 200, elementHeight: 400 };
  const below = { viewportHeight: 844, elementTop: 700, elementHeight: 400 };
  assert.equal(shouldRecenter({ coarsePointer: true, ...below }), false);
  assert.equal(shouldRecenter({ coarsePointer: false, ...onScreen }), false);
  assert.equal(shouldRecenter({ coarsePointer: false, ...below }), true);
  assert.equal(shouldRecenter({ coarsePointer: false, ...below, elementTop: -50 }), true);
});

test("the intro is marked seen when it starts, not when it finishes", () => {
  const src = readFileSync(new URL("../components/range-intro.tsx", import.meta.url), "utf8");
  assert.match(src, /useEffect\(\(\) => \{\s*markRangeIntroSeen\(\);\s*\}, \[\]\);/);
  assert.doesNotMatch(src, /step === "live"\) \{\s*markRangeIntroSeen/);
});

test("skip and finish share the seen flag, with a storage fallback", () => {
  const blocked = {
    getItem: () => {
      throw new Error("blocked");
    },
    setItem: () => {
      throw new Error("blocked");
    },
  };
  let value: string | null = null;
  const session = {
    getItem: () => value,
    setItem: (_key: string, next: string) => {
      value = next;
    },
  };
  assert.equal(readIntroSeen([blocked, session], false), false);
  assert.equal(writeIntroSeen([blocked, session]), true);
  assert.equal(value, "1");
  assert.equal(readIntroSeen([blocked, session], false), true);
  assert.equal(shouldPlayIntro(true, false), false);
});

test("reduced motion and Instagram use a static heat treatment", () => {
  assert.equal(plainHeat({ reducedMotion: true, instagram: false }), true);
  assert.equal(plainHeat({ reducedMotion: false, instagram: true }), true);
  assert.equal(plainHeat({ reducedMotion: false, instagram: false, deviceMemory: 2 }), true);
  assert.equal(plainHeat({ reducedMotion: false, instagram: false, deviceMemory: 8 }), false);
});

test("re-center aims the waterfall at the middle of the viewport", () => {
  assert.equal(centerScrollTop(0, 800, 900, 400), 700);
  assert.equal(centerScrollTop(100, 800, 0, 400), 0);
});
