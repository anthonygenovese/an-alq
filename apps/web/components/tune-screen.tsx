// SPDX-License-Identifier: MIT
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  DEFAULT_A4,
  MAX_A4,
  MIN_A4,
  PitchSmoother,
  clampA4,
  detectPitch,
  midiToFrequency,
  noteLabel,
  pianoKeys,
  readNote,
  type NoteReading,
} from "../lib/tuner/pitch";
import { oscillatorTone, type ToneSource, type ToneSourceFactory } from "../lib/tuner/tone-source";
import "./tune.css";

const A4_KEY = "an-alq.tune.a4";
const IN_TUNE_CENTS = 5;
/** Analysis window. 8192 samples (~170 ms at 48 kHz) holds two periods of A0 (27.5 Hz). */
const FFT_SIZE = 8192;
/** About 20 analyses a second is plenty for a needle and cheap on phones. */
const ANALYSE_EVERY_MS = 50;
/** Hold the last reading this long after the note dies so it can be read. */
const HOLD_MS = 1200;
const KEYS = pianoKeys();

/** Swap this for a sampled-piano factory later; the screen only knows ToneSource. */
const toneFactory: ToneSourceFactory = oscillatorTone;

type MicState =
  "idle" | "requesting" | "listening" | "denied" | "unsupported" | "insecure" | "error";

type Reading = NoteReading & { freq: number; clarity: number };

type AudioCtor = typeof AudioContext;

function audioContextCtor(): AudioCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { AudioContext?: AudioCtor; webkitAudioContext?: AudioCtor };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

function readA4(): number {
  try {
    const raw = window.localStorage.getItem(A4_KEY);
    return raw === null ? DEFAULT_A4 : clampA4(Number(raw));
  } catch {
    return DEFAULT_A4;
  }
}

export function TuneScreen() {
  const [mic, setMic] = useState<MicState>("idle");
  const [errorText, setErrorText] = useState<string | null>(null);
  const [reading, setReading] = useState<Reading | null>(null);
  const [a4, setA4] = useState(DEFAULT_A4);
  const [a4Draft, setA4Draft] = useState(String(DEFAULT_A4));
  const [refMidi, setRefMidi] = useState(69);
  const [playing, setPlaying] = useState(false);

  const ctxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const toneRef = useRef<ToneSource | null>(null);
  const rafRef = useRef<number | null>(null);
  const a4Ref = useRef(DEFAULT_A4);
  const smootherRef = useRef(new PitchSmoother(5));

  // Availability check after mount (SSR has no window).
  useEffect(() => {
    if (!window.isSecureContext) setMic("insecure");
    else if (!navigator.mediaDevices?.getUserMedia || !audioContextCtor()) setMic("unsupported");
    const saved = readA4();
    setA4(saved);
    setA4Draft(String(saved));
    a4Ref.current = saved;
  }, []);

  const ensureContext = useCallback((): AudioContext | null => {
    const Ctor = audioContextCtor();
    if (!Ctor) return null;
    if (!ctxRef.current || ctxRef.current.state === "closed") ctxRef.current = new Ctor();
    // iOS Safari starts suspended until a tap; resume inside the gesture.
    if (ctxRef.current.state !== "running") void ctxRef.current.resume();
    return ctxRef.current;
  }, []);

  const stopListening = useCallback(() => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    sourceRef.current?.disconnect();
    sourceRef.current = null;
    analyserRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    smootherRef.current.reset();
  }, []);

  const startListening = useCallback(async () => {
    if (!window.isSecureContext) return setMic("insecure");
    if (!navigator.mediaDevices?.getUserMedia) return setMic("unsupported");
    const ctx = ensureContext();
    if (!ctx) return setMic("unsupported");
    setMic("requesting");
    setErrorText(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
          channelCount: 1,
        },
        video: false,
      });
      streamRef.current = stream;
      if (ctx.state !== "running") await ctx.resume();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = FFT_SIZE;
      analyser.smoothingTimeConstant = 0;
      source.connect(analyser);
      sourceRef.current = source;
      analyserRef.current = analyser;
      setMic("listening");

      const buffer = new Float32Array(analyser.fftSize);
      let last = 0;
      let lastHeard = 0;
      const tick = (time: number) => {
        rafRef.current = requestAnimationFrame(tick);
        if (time - last < ANALYSE_EVERY_MS) return;
        last = time;
        const node = analyserRef.current;
        if (!node) return;
        node.getFloatTimeDomainData(buffer);
        const result = detectPitch(buffer, { sampleRate: ctx.sampleRate });
        if (result.kind === "pitch") {
          lastHeard = time;
          const freq = smootherRef.current.push(result.freq);
          setReading({ ...readNote(freq, a4Ref.current), freq, clarity: result.clarity });
        } else if (time - lastHeard > HOLD_MS) {
          smootherRef.current.reset();
          setReading(null);
        }
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch (error) {
      stopListening();
      const name = error instanceof DOMException ? error.name : "";
      if (name === "NotAllowedError" || name === "SecurityError") setMic("denied");
      else {
        setMic("error");
        setErrorText(
          name === "NotFoundError"
            ? "No microphone was found on this device."
            : "The microphone could not be started. Close other apps using it and try again.",
        );
      }
    }
  }, [ensureContext, stopListening]);

  const stopAll = useCallback(() => {
    stopListening();
    setReading(null);
    setMic((state) => (state === "listening" || state === "requesting" ? "idle" : state));
  }, [stopListening]);

  // Resume the context when the tab comes back (iOS suspends it in the background).
  useEffect(() => {
    const onVisible = () => {
      const ctx = ctxRef.current;
      if (
        document.visibilityState === "visible" &&
        ctx &&
        ctx.state !== "running" &&
        ctx.state !== "closed"
      ) {
        void ctx.resume();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  // Leaving the tab: stop the mic, the tone and close the context.
  useEffect(
    () => () => {
      stopListening();
      toneRef.current?.dispose();
      toneRef.current = null;
      void ctxRef.current?.close().catch(() => undefined);
      ctxRef.current = null;
    },
    [stopListening],
  );

  const commitA4 = (raw: string) => {
    const next = clampA4(Number(raw));
    setA4(next);
    setA4Draft(String(next));
    a4Ref.current = next;
    try {
      window.localStorage.setItem(A4_KEY, String(next));
    } catch {
      // storage blocked: the value lasts for this visit
    }
    if (toneRef.current?.playing) toneRef.current.play(midiToFrequency(refMidi, next));
  };

  const toggleTone = () => {
    const ctx = ensureContext();
    if (!ctx) return;
    if (!toneRef.current) toneRef.current = toneFactory(ctx);
    if (toneRef.current.playing) {
      toneRef.current.stop();
      setPlaying(false);
    } else {
      toneRef.current.play(midiToFrequency(refMidi, a4));
      setPlaying(true);
    }
  };

  const pickRef = (midi: number) => {
    const next = Math.min(KEYS.at(-1)!.midi, Math.max(KEYS[0]!.midi, midi));
    setRefMidi(next);
    if (toneRef.current?.playing) toneRef.current.play(midiToFrequency(next, a4));
  };

  const cents = reading ? Math.max(-50, Math.min(50, reading.cents)) : 0;
  const inTune = reading !== null && Math.abs(reading.cents) <= IN_TUNE_CENTS;
  const listening = mic === "listening";

  return (
    <main className="tune">
      {/* A div, not a <header>: the theme switch treats every <header> as an obstacle. */}
      <div className="tune-top">
        <div>
          <p className="eyebrow">Tune</p>
          <h1>Piano tuner</h1>
        </div>
        <p className="demo-flag">A4 = {a4} Hz</p>
      </div>

      <section
        className={`tune-meter${inTune ? " is-in-tune" : ""}${reading ? " has-note" : ""}`}
        aria-label="Tuner readout"
        data-toggle-avoid=""
      >
        <p className="tune-note" aria-live="polite">
          <span className="tune-note-name">{reading ? reading.name : "–"}</span>
          <span className="tune-note-octave">{reading ? reading.octave : ""}</span>
        </p>
        <p className="tune-cents">
          {reading
            ? `${reading.cents >= 0 ? "+" : "−"}${Math.abs(reading.cents).toFixed(1)}¢`
            : "—"}
          <span className="tune-verdict">
            {reading
              ? inTune
                ? "in tune"
                : reading.cents > 0
                  ? "sharp"
                  : "flat"
              : listening
                ? "play a note"
                : ""}
          </span>
        </p>
        <div
          className="tune-bar"
          role="meter"
          aria-label="Cents from target"
          aria-valuemin={-50}
          aria-valuemax={50}
          aria-valuenow={Math.round(cents)}
        >
          <span className="tune-bar-zone" aria-hidden="true" />
          <span className="tune-bar-center" aria-hidden="true" />
          <span
            className="tune-bar-track"
            aria-hidden="true"
            style={{ transform: `translateX(${cents.toFixed(2)}%)` }}
          >
            <span className="tune-bar-needle" />
          </span>
          <span className="tune-bar-scale" aria-hidden="true">
            <span>−50</span>
            <span>0</span>
            <span>+50</span>
          </span>
        </div>
        <p className="tune-hz">
          {reading ? (
            <>
              {reading.freq.toFixed(2)} Hz <span>· target {reading.target.toFixed(2)} Hz</span>
            </>
          ) : (
            "— Hz"
          )}
        </p>
      </section>

      <section className="tune-controls" aria-label="Microphone">
        {listening || mic === "requesting" ? (
          <button type="button" className="tune-primary" onClick={stopAll}>
            Stop
          </button>
        ) : (
          <button
            type="button"
            className="tune-primary"
            onClick={() => void startListening()}
            disabled={mic === "unsupported" || mic === "insecure"}
          >
            {mic === "denied" || mic === "error" ? "Try again" : "Start tuner"}
          </button>
        )}
        <p className={`tune-status is-${mic}`} role="status">
          {statusText(mic, errorText)}
        </p>
      </section>

      <section className="tune-ref" aria-label="Reference tone">
        <h2>Reference tone</h2>
        <div className="tune-ref-row">
          <button
            type="button"
            className="tune-step"
            onClick={() => pickRef(refMidi - 1)}
            aria-label="Semitone down"
          >
            −
          </button>
          <label className="sr-only" htmlFor="tune-ref-note">
            Reference note
          </label>
          <select
            id="tune-ref-note"
            value={refMidi}
            onChange={(e) => pickRef(Number(e.target.value))}
          >
            {KEYS.map((key) => (
              <option key={key.midi} value={key.midi}>
                {key.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="tune-step"
            onClick={() => pickRef(refMidi + 1)}
            aria-label="Semitone up"
          >
            +
          </button>
          <button type="button" className="tune-play" aria-pressed={playing} onClick={toggleTone}>
            {playing ? "Stop" : "Play"}
          </button>
        </div>
        <p className="tune-ref-hz">
          {noteLabel(refMidi)} · {midiToFrequency(refMidi, a4).toFixed(2)} Hz
          {reading ? (
            <button type="button" className="tune-link" onClick={() => pickRef(reading.midi)}>
              Use {reading.name}
              {reading.octave}
            </button>
          ) : null}
        </p>
        <div className="tune-a4">
          <label htmlFor="tune-a4">A4 reference (Hz)</label>
          <input
            id="tune-a4"
            type="number"
            inputMode="decimal"
            min={MIN_A4}
            max={MAX_A4}
            step={0.1}
            value={a4Draft}
            onChange={(e) => setA4Draft(e.target.value)}
            onBlur={(e) => commitA4(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") commitA4((e.target as HTMLInputElement).value);
            }}
          />
          <button type="button" className="tune-link" onClick={() => commitA4(String(DEFAULT_A4))}>
            Reset to 440
          </button>
        </div>
      </section>
      <p className="tune-foot">
        Audio stays on this device. Nothing is recorded or sent. Play one key at a time, close to
        the phone or laptop mic.
      </p>
    </main>
  );
}

function statusText(mic: MicState, errorText: string | null): string {
  switch (mic) {
    case "idle":
      return "Tap Start tuner and allow the microphone.";
    case "requesting":
      return "Waiting for microphone permission…";
    case "listening":
      return "Listening. Play a single note.";
    case "denied":
      return "Microphone blocked. On iPhone: Settings › Safari › Microphone › Allow (or the aA menu › Website Settings). In Chrome: the lock icon in the address bar › Microphone › Allow. Then tap Try again.";
    case "unsupported":
      return "This browser can't use the microphone for the tuner. Try current Safari, Chrome, Firefox or Edge.";
    case "insecure":
      return "The tuner needs a secure (https) page to use the microphone.";
    case "error":
      return errorText ?? "The microphone could not be started.";
  }
}
