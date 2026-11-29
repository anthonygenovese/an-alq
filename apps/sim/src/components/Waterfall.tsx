// SPDX-License-Identifier: MIT
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import { drawsFromRound } from "../engine/signature.js";
import type { TrainingRound } from "../engine/types.js";
import { formatMhz } from "../format.js";
import { Spectrogram } from "../gl/Spectrogram.js";
import {
  COUNTDOWN_FROM,
  COUNTDOWN_STEP_MS,
  readWaterfallMode,
  type WaterfallPlayMode,
} from "../gl/play-mode.js";

interface WaterfallProps {
  round: TrainingRound;
  paused: boolean;
  /** When true, do not create the spectrogram or start its frame loop. */
  hold?: boolean;
}

export const Waterfall = memo(function Waterfall({ round, paused, hold = false }: WaterfallProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const scopeRef = useRef<Spectrogram | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const draws = useMemo(() => drawsFromRound(round), [round]);
  const primaryIndex = round.emitters.findIndex((emitter) => emitter.role === "primary");
  const primary = primaryIndex >= 0 ? draws[primaryIndex] : undefined;
  const bins = round.display.bins;
  const bracket = primary ? bracketBox(primary.centerBin, primary.widthBins, bins) : null;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => ({
    t,
    label: formatMhz(round.display.startMhz + (round.display.stopMhz - round.display.startMhz) * t),
  }));

  const roundRef = useRef(round);
  roundRef.current = round;
  const plotRef = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<WaterfallPlayMode>("loop");
  const [animating, setAnimating] = useState(false);
  const [played, setPlayed] = useState(false);
  const [count, setCount] = useState<number | null>(null);
  const [announce, setAnnounce] = useState("");
  const [holdUsed, setHoldUsed] = useState(false);
  const countdownTimer = useRef(0);

  // One Spectrogram (and one WebGL context) per mounted canvas. A new round or
  // node entry swaps the data in place instead of tearing the context down.
  useEffect(() => {
    if (hold) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const scope = new Spectrogram(canvas);
    scopeRef.current = scope;
    // Developer option: ?waterfall=loop|start|once|inview|hold (see play-mode.ts).
    const { mode: chosen } = readWaterfallMode();
    setMode(chosen);
    scope.setActivityListener((running) => {
      setAnimating(running);
      if (running) setPlayed(true);
    });
    scope.setRound(roundRef.current);
    scope.setMode(chosen);
    return () => {
      window.clearTimeout(countdownTimer.current);
      scope.destroy();
      scopeRef.current = null;
    };
  }, [hold]);

  useEffect(() => {
    scopeRef.current?.setRound(round);
  }, [round]);

  // Start / Replay: 3-2-1, then one pass. The final frame then stays on screen.
  const runCountdown = useCallback(() => {
    if (count !== null) return;
    window.clearTimeout(countdownTimer.current);
    const tick = (n: number) => {
      if (n <= 0) {
        setCount(null);
        setAnnounce("Playing");
        scopeRef.current?.play();
        return;
      }
      setCount(n);
      setAnnounce(String(n));
      countdownTimer.current = window.setTimeout(() => tick(n - 1), COUNTDOWN_STEP_MS);
    };
    tick(COUNTDOWN_FROM);
  }, [count]);

  // inview: one pass when about half the waterfall is visible. Scrolling away and back does
  // not replay; leaving the page (tab hidden) and returning does, as does a tap.
  useEffect(() => {
    if (mode !== "inview") return;
    const plot = plotRef.current;
    if (!plot || typeof IntersectionObserver !== "function") {
      scopeRef.current?.play();
      return;
    }
    let armed = true;
    let visible = false;
    const fire = () => {
      if (!armed || !visible) return;
      armed = false;
      scopeRef.current?.play();
    };
    const observer = new IntersectionObserver(
      (entries) => {
        visible = entries.some((entry) => entry.isIntersecting);
        fire();
      },
      { threshold: 0.5 },
    );
    observer.observe(plot);
    const onVisibility = () => {
      if (document.visibilityState === "hidden") armed = true;
      else fire();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [mode]);

  // hold: rows scroll only while the pointer or Space is held. Release keeps the frame.
  const holdStart = () => {
    setHoldUsed(true);
    scopeRef.current?.play(Number.POSITIVE_INFINITY);
  };
  const holdEnd = () => scopeRef.current?.stop();
  const holdHandlers =
    mode === "hold"
      ? {
          tabIndex: 0,
          role: "button",
          "aria-label": "Hold to play the waterfall",
          "aria-pressed": animating,
          onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
            if (event.button !== 0) return;
            event.currentTarget.setPointerCapture?.(event.pointerId);
            holdStart();
          },
          onPointerUp: holdEnd,
          onPointerCancel: holdEnd,
          onLostPointerCapture: holdEnd,
          onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => {
            if (event.key !== " " && event.code !== "Space") return;
            event.preventDefault();
            if (!event.repeat) holdStart();
          },
          onKeyUp: (event: KeyboardEvent<HTMLDivElement>) => {
            if (event.key !== " " && event.code !== "Space") return;
            event.preventDefault();
            holdEnd();
          },
          onBlur: holdEnd,
        }
      : {};
  const showStart = (mode === "start" || mode === "once") && !animating && count === null;
  const startLabel = mode === "once" || played ? "Replay" : "Start";

  useEffect(() => {
    scopeRef.current?.setPaused(paused);
  }, [paused, round]);

  return (
    <div className="scope">
      <div
        ref={plotRef}
        className={`scope-plot mode-${mode}`}
        data-waterfall-mode={mode}
        data-waterfall-animating={animating ? "true" : "false"}
        {...holdHandlers}
        onClick={mode === "inview" ? () => scopeRef.current?.play() : undefined}
        onMouseMove={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          const ratio = (event.clientX - rect.left) / rect.width;
          const mhz =
            round.display.startMhz + ratio * (round.display.stopMhz - round.display.startMhz);
          setHover(formatMhz(mhz));
        }}
        onMouseLeave={() => setHover(null)}
      >
        <canvas ref={canvasRef} data-range-waterfall="" aria-hidden="true" />
        {bracket ? (
          <div className="bracket" style={{ left: `${bracket.left}%`, width: `${bracket.width}%` }}>
            <span>UNKNOWN</span>
          </div>
        ) : null}
        <div className="scope-now">NOW</div>
        <div className="scope-readout">{hover ?? "sweep"}</div>
        {showStart ? (
          <button type="button" className="scope-start" onClick={runCountdown}>
            {startLabel}
          </button>
        ) : null}
        {count !== null ? (
          <div className="scope-countdown" key={count} aria-hidden="true">
            {count}
          </div>
        ) : null}
        {mode === "hold" ? (
          <div className={holdUsed ? "scope-hint is-used" : "scope-hint"} aria-hidden="true">
            Hold to play
          </div>
        ) : null}
        {mode === "loop" ? null : (
          <span className="scope-live" aria-live="polite" role="status">
            {announce}
          </span>
        )}
      </div>
      <div className="axis" aria-hidden="true">
        {ticks.map((tick) => (
          <span key={tick.t} style={{ left: `${tick.t * 100}%` }}>
            {tick.label}
          </span>
        ))}
      </div>
    </div>
  );
});

function bracketBox(
  centerBin: number,
  widthBins: number,
  bins: number,
): { left: number; width: number } {
  const rawLeft = ((centerBin - widthBins / 2) / bins) * 100;
  const rawRight = ((centerBin + widthBins / 2) / bins) * 100;
  const left = Math.max(0, Math.min(98, rawLeft));
  const right = Math.max(left + 1.5, Math.min(100, rawRight));
  return { left, width: right - left };
}
