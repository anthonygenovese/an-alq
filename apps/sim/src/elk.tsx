// SPDX-License-Identifier: MIT
"use client";

import { useEffect, useRef, useState } from "react";
import { TRAINING_DISCLAIMER } from "@an-alq/emitters";
import { ElkScope } from "./components/ElkScope.js";
import {
  ELK_SCENARIOS,
  explainElk,
  scenarioPassed,
  scenarioStatus,
  visibleCard,
} from "./engine/elk-series.js";
import { truthLabel, type FalseDefinition } from "./engine/elk-labels.js";
import { accuracy } from "./engine/scoring.js";
import { CLASSIFY_WINDOW_MS, type Difficulty } from "./engine/types.js";
import { useElkSeries, type ElkSeriesController } from "./useElkSeries.js";
import type { Grade } from "./engine/scoring.js";
import "./styles.css";

const DIFFICULTIES: ReadonlyArray<{ id: Difficulty; label: string }> = [
  { id: "recruit", label: "Recruit" },
  { id: "operator", label: "Operator" },
  { id: "lead", label: "Lead" },
];

function Clock({
  subscribe,
  grade,
}: {
  subscribe: ElkSeriesController["subscribe"];
  grade: Grade | null;
}) {
  const clockRef = useRef<HTMLElement>(null);
  const ringRef = useRef<SVGCircleElement>(null);
  useEffect(() => {
    const write = (text: string, state: string, fraction: number) => {
      if (clockRef.current) {
        clockRef.current.textContent = text;
        clockRef.current.dataset.state = state;
      }
      if (ringRef.current) ringRef.current.style.strokeDashoffset = String(201.06 * (1 - fraction));
    };
    if (grade) {
      const timeout = grade.reason === "timeout";
      write(
        timeout ? "2000" : String(Math.round(grade.elapsedMs)),
        grade.correct ? "ok" : "bad",
        timeout ? 0 : Math.max(0, (CLASSIFY_WINDOW_MS - grade.elapsedMs) / CLASSIFY_WINDOW_MS),
      );
      return;
    }
    return subscribe((sample) => {
      write(
        sample.acquire ? "LOCK" : String(Math.ceil(sample.remainingMs)),
        sample.acquire ? "lock" : sample.remainingMs < 500 ? "hot" : "live",
        sample.acquire ? 1 : sample.remainingMs / CLASSIFY_WINDOW_MS,
      );
    });
  }, [grade, subscribe]);

  return (
    <div className="timer" role="timer" aria-label="Classification window">
      <svg viewBox="0 0 80 80" aria-hidden="true">
        <circle cx="40" cy="40" r="32" className="ring-track" />
        <circle ref={ringRef} cx="40" cy="40" r="32" className="ring-value" />
      </svg>
      <div>
        <span className="clock-kicker">LEFT</span>
        <strong ref={clockRef} className="clock-value">
          2000
        </strong>
        <span>ms</span>
      </div>
    </div>
  );
}

const DEFINITIONS: ReadonlyArray<{ id: FalseDefinition; label: string }> = [
  { id: "emitter", label: "Emitter" },
  { id: "target", label: "Target" },
  { id: "measurement", label: "Measurement" },
];

/** Ten-scenario ELK waterfall. Progress stays in this session. */
export function ElkTrainer() {
  const series = useElkSeries();
  const [definition, setDefinition] = useState<FalseDefinition>("emitter");
  const { scenario, question, frame, progress, grade, togglePaused, answer, next } = series;
  const phase = grade ? "feedback" : "live";
  const explanation = grade ? explainElk(scenario, question, grade) : null;
  const card = visibleCard(frame.card, series.difficulty);
  const passed = ELK_SCENARIOS.filter((_, index) => scenarioPassed(progress, index)).length;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;
      if (event.key === " ") {
        event.preventDefault();
        togglePaused();
        return;
      }
      if ((event.key === "n" || event.key === "Enter") && phase === "feedback" && !progress.done) {
        event.preventDefault();
        next();
        return;
      }
      if (phase === "feedback" || progress.done) return;
      const digit = Number.parseInt(event.key, 10);
      if (!Number.isInteger(digit) || digit < 1 || digit > 4) return;
      const choice = question.choices[digit - 1];
      if (!choice) return;
      event.preventDefault();
      answer(choice.id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [answer, next, phase, progress.done, question.choices, togglePaused]);

  const lastTrace = progress.traceIndex >= scenario.questions.length - 1;

  return (
    <div className="app elk-app">
      <header className="top">
        <div className="brand">
          <p className="eyebrow">ELK</p>
          <h1>Waterfall series</h1>
        </div>
        <div className="top-actions">
          <a className="text-link" href="/range">
            T1 range
          </a>
          <p className="lit-count">
            {passed} passed / {ELK_SCENARIOS.length}
          </p>
        </div>
      </header>
      <div className="banner" role="note">
        {TRAINING_DISCLAIMER} Observation and classification only. Sim units, not frequencies.
      </div>
      <main>
        <ol className="elk-rail" aria-label="Scenarios">
          {ELK_SCENARIOS.map((item, index) => {
            const status = scenarioStatus(progress, index);
            return (
              <li key={item.id}>
                <button
                  type="button"
                  disabled
                  aria-current={status === "current" ? "step" : undefined}
                  className={`elk-step is-${status}`}
                >
                  {item.number}
                </button>
              </li>
            );
          })}
        </ol>
        <div className="stage">
          <section className="scope-column" aria-label="ELK waterfall">
            <div className="scope-title">
              <h2>
                {scenario.number}. {scenario.name}
              </h2>
              <p>
                {scenario.block} · tier {scenario.tier} · {scenario.bands.join(" / ")}
              </p>
            </div>
            <ElkScope frame={frame} seed={series.sessionSeed} revealed={phase === "feedback"} />
            <p className="caption">
              Lanes are illustrative sim-unit bands. The amber line marks the review row. Ground
              truth is the injection record, not this picture.
            </p>
          </section>
          <div className="side">
            <aside className="hud">
              <div className="strip-figures" aria-label="Score">
                <div>
                  <span>Points</span>
                  <strong>{progress.stats.points}</strong>
                </div>
                <div>
                  <span>Accuracy</span>
                  <strong>{Math.round(accuracy(progress.stats) * 100)}</strong>
                </div>
                <div>
                  <span>Streak</span>
                  <strong>{progress.stats.streak}</strong>
                </div>
                <div>
                  <span>Trace</span>
                  <strong>
                    {progress.traceIndex + 1}/{scenario.questions.length}
                  </strong>
                </div>
              </div>
              <Clock subscribe={series.subscribe} grade={grade} />
              <div className="diff" role="radiogroup" aria-label="Difficulty">
                {DIFFICULTIES.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={series.difficulty === item.id}
                    className={series.difficulty === item.id ? "is-on" : ""}
                    onClick={() => series.setDifficulty(item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <div className="diff def-row" role="radiogroup" aria-label="False definition">
                {DEFINITIONS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={definition === item.id}
                    className={definition === item.id ? "is-on" : ""}
                    onClick={() => setDefinition(item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <p className="seed">
                {phase === "feedback"
                  ? `Truth label under ${definition}: ${truthLabel(scenario.record, definition)}.`
                  : "The resolved truth label stays in the record until you answer."}{" "}
                Switching definition does not change the question key.
              </p>
              <div className="control-row">
                <button type="button" onClick={series.togglePaused}>
                  {series.paused ? "Resume" : "Pause"}
                </button>
                <button type="button" onClick={series.restart}>
                  Restart
                </button>
              </div>
            </aside>
            <section className="classify" aria-label="Classification">
              <div className="classify-head">
                <h2>Classify</h2>
                <p>{scenario.callWindow}</p>
              </div>
              <p className="hint">{scenario.learningGoal}</p>
              {card.length > 0 ? (
                <ul className="elk-card">
                  {card.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              ) : (
                <p className="hint">Lead readout. Use the picture.</p>
              )}
              <p className="elk-prompt">{question.prompt}</p>
              <div className="cards" role="listbox" aria-label="Answers">
                {question.choices.map((item, index) => {
                  const picked = series.choiceId === item.id;
                  const correct = phase === "feedback" && item.id === series.answerId;
                  const wrong = phase === "feedback" && picked && !correct;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="option"
                      aria-selected={picked}
                      disabled={phase === "feedback" || progress.done}
                      className={["card", correct ? "is-correct" : "", wrong ? "is-wrong" : ""]
                        .filter(Boolean)
                        .join(" ")}
                      onClick={() => answer(item.id)}
                    >
                      <span className="card-key">{index + 1}</span>
                      <span className="card-copy">
                        <strong>{item.label}</strong>
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="feedback" aria-live="polite">
                {progress.done ? (
                  <p>
                    Series complete. {passed} of {ELK_SCENARIOS.length} scenarios passed.{" "}
                    {progress.stats.points} points.
                  </p>
                ) : null}
                {explanation ? (
                  <>
                    <h3 className={grade?.correct ? "ok" : "bad"}>{explanation.headline}</h3>
                    <p>{explanation.detail}</p>
                    <p>{explanation.recordLine}</p>
                    {explanation.glossary ? <p className="gloss">{explanation.glossary}</p> : null}
                    <button type="button" className="next" onClick={next} disabled={progress.done}>
                      {lastTrace && progress.scenarioIndex === ELK_SCENARIOS.length - 1
                        ? "Finish"
                        : lastTrace
                          ? "Next scenario"
                          : "Next trace"}
                    </button>
                  </>
                ) : (
                  <p className="hint">
                    Keys 1–4 answer. {CLASSIFY_WINDOW_MS} ms. N next. Space pause.
                  </p>
                )}
              </div>
              <details className="elk-log">
                <summary>
                  Drawn suite profile, sim units. Not every role is on in this scenario.
                </summary>
                <ul>
                  {series.drawn.map((item) => (
                    <li key={item.role}>
                      {item.role}: {item.category}. Interval {item.interval} sim, width {item.width}{" "}
                      sim.
                    </li>
                  ))}
                </ul>
              </details>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
