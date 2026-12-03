// SPDX-License-Identifier: MIT
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  advanceElkProgress,
  ELK_SCENARIOS,
  frameFor,
  gradeElkProgress,
  initialElkProgress,
  questionAnswer,
  tierDifficulty,
  type ElkProgress,
  type ElkScenario,
} from "./engine/elk-series.js";
import { drawElkParameters, type DrawnParameter } from "./engine/elk-paint.js";
import { hashSeed } from "./engine/prng.js";
import type { Grade } from "./engine/scoring.js";
import { CLASSIFY_WINDOW_MS, type Difficulty } from "./engine/types.js";

const ACQUIRE_MS = 800;

export interface ElkClock {
  acquire: boolean;
  remainingMs: number;
}

export function useElkSeries() {
  const [sessionSeed, setSessionSeed] = useState(() => freshSeed());
  const [progress, setProgress] = useState<ElkProgress>(initialElkProgress);
  const [difficulty, setDifficultyState] = useState<Difficulty>("recruit");
  const [paused, setPaused] = useState(false);
  const [grade, setGrade] = useState<Grade | null>(null);
  const [choiceId, setChoiceId] = useState<string | null>(null);
  const pinned = useRef(false);

  const scenario: ElkScenario = ELK_SCENARIOS[progress.scenarioIndex] ?? ELK_SCENARIOS[0]!;
  const question = scenario.questions[progress.traceIndex] ?? scenario.questions[0]!;
  const frame = useMemo(
    () => frameFor(scenario, progress.traceIndex),
    [scenario, progress.traceIndex],
  );
  const drawn = useMemo(() => drawElkParameters(sessionSeed), [sessionSeed]);

  const elapsedRef = useRef(0);
  const runningSince = useRef<number | null>(null);
  const locked = useRef(false);
  const progressRef = useRef(progress);
  const listeners = useRef(new Set<(sample: ElkClock) => void>());
  progressRef.current = progress;

  const readElapsed = useCallback(() => {
    const since = runningSince.current;
    return elapsedRef.current + (since === null ? 0 : performance.now() - since);
  }, []);

  const freeze = useCallback(() => {
    if (runningSince.current === null) return;
    elapsedRef.current += performance.now() - runningSince.current;
    runningSince.current = null;
  }, []);

  const publish = useCallback((elapsed: number) => {
    const acquire = elapsed < ACQUIRE_MS;
    const remainingMs = acquire
      ? CLASSIFY_WINDOW_MS
      : Math.max(0, CLASSIFY_WINDOW_MS - (elapsed - ACQUIRE_MS));
    const sample = { acquire, remainingMs };
    for (const listener of listeners.current) listener(sample);
  }, []);

  const answer = useCallback(
    (id: string | null) => {
      if (locked.current || progressRef.current.done) return;
      const elapsed = readElapsed();
      const classify = Math.max(0, elapsed - ACQUIRE_MS);
      if (id === null && classify < CLASSIFY_WINDOW_MS) return;
      locked.current = true;
      freeze();
      const next = gradeElkProgress(
        progressRef.current,
        id,
        id === null ? CLASSIFY_WINDOW_MS + 1 : Math.min(CLASSIFY_WINDOW_MS, classify),
      );
      if (!next.grade) return;
      setProgress(next.progress);
      setGrade(next.grade);
      setChoiceId(id);
    },
    [freeze, readElapsed],
  );

  const subscribe = useCallback((listener: (sample: ElkClock) => void) => {
    listeners.current.add(listener);
    return () => {
      listeners.current.delete(listener);
    };
  }, []);

  const togglePaused = useCallback(() => setPaused((value) => !value), []);
  const next = useCallback(() => setProgress((value) => advanceElkProgress(value)), []);

  const setDifficulty = useCallback((value: Difficulty) => {
    pinned.current = true;
    setDifficultyState(value);
  }, []);

  useEffect(() => {
    if (pinned.current) return;
    setDifficultyState(tierDifficulty(scenario.tier));
  }, [scenario.tier, progress.scenarioIndex]);

  useEffect(() => {
    locked.current = progress.awaitingNext || progress.done;
    elapsedRef.current = 0;
    runningSince.current = null;
    if (!progress.awaitingNext) {
      setGrade(null);
      setChoiceId(null);
    }
  }, [progress.scenarioIndex, progress.traceIndex, progress.awaitingNext, progress.done]);

  useEffect(() => {
    if (paused || grade || progress.done) {
      freeze();
      return;
    }
    if (runningSince.current === null) runningSince.current = performance.now();
    let raf = 0;
    const tick = () => {
      const elapsed = readElapsed();
      publish(elapsed);
      if (elapsed >= ACQUIRE_MS + CLASSIFY_WINDOW_MS) {
        answer(null);
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [
    paused,
    grade,
    progress.done,
    progress.scenarioIndex,
    progress.traceIndex,
    answer,
    freeze,
    publish,
    readElapsed,
  ]);

  useEffect(() => {
    if (!grade || paused || progress.done) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setTimeout(() => {
      setProgress((value) => advanceElkProgress(value));
    }, 6800);
    return () => window.clearTimeout(timer);
  }, [grade, paused, progress.done, progress.scenarioIndex, progress.traceIndex]);

  return {
    sessionSeed,
    progress,
    scenario,
    question,
    frame,
    drawn,
    difficulty,
    paused,
    grade,
    choiceId,
    answerId: questionAnswer(scenario, question),
    subscribe,
    setDifficulty,
    togglePaused,
    answer,
    next,
    restart: () => {
      pinned.current = false;
      setPaused(false);
      setGrade(null);
      setChoiceId(null);
      setSessionSeed(freshSeed());
      setDifficultyState("recruit");
      setProgress(initialElkProgress());
    },
  };
}

export type ElkSeriesController = ReturnType<typeof useElkSeries>;
export type { DrawnParameter };

function freshSeed(): number {
  return hashSeed(`elk:${Date.now()}:${Math.random()}`) || 1;
}
