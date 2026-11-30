// SPDX-License-Identifier: MIT
"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { WATCH_CARDS, sortedCards, watchBot } from "../lib/watch/data";
import { DECAY_CONFIG, hoursLabel, isWindowHours, type WindowHours } from "../lib/time-decay";
import { DecayCircle } from "./decay-circle";
import { useTimeDecay } from "./use-time-decay";
import { WatchCardView } from "./watch-card";
import { WatchChips, countByBot, useBotFilter } from "./watch-chips";
import "./watch.css";

const WINDOW_KEY = "an-alq.relay.window";
const CARDS = sortedCards(WATCH_CARDS);

/**
 * RELAY, live view: only cards inside the decay window, fading on the shared curve and
 * dropping off at the edge. Same data and decay module as FEED.
 */
export function RelayLive() {
  const [windowHours, setWindowHours] = useState<WindowHours>(DECAY_CONFIG.WINDOW_HOURS);
  const [filter, setFilter] = useBotFilter();
  const { circle } = useTimeDecay(CARDS, windowHours);

  useEffect(() => {
    try {
      const saved = Number(window.localStorage.getItem(WINDOW_KEY));
      if (isWindowHours(saved)) setWindowHours(saved);
    } catch {
      // storage blocked: keep the default
    }
  }, []);

  const chooseWindow = (hours: WindowHours) => {
    setWindowHours(hours);
    try {
      window.localStorage.setItem(WINDOW_KEY, String(hours));
    } catch {
      // storage blocked: the choice lasts for this visit
    }
  };

  const entries = circle?.entries ?? [];
  const shown = filter === "all" ? entries : entries.filter((e) => e.item.bot === filter);
  const counts = countByBot(entries.map((e) => e.item));
  const sped = circle && circle.accel > 1;
  const caption = circle
    ? `${entries.length} cards on the circle · window ${hoursLabel(circle.effectiveWindowMs)}${
        sped ? ` (sped up ×${circle.accel.toFixed(2)} from ${windowHours}h)` : ""
      }`
    : "Reading the clock…";

  return (
    <main className="watch relay-live">
      <header className="watch-top">
        <div>
          <p className="eyebrow">Relay</p>
          <h1>Live watch</h1>
        </div>
        <div className="watch-window" role="group" aria-label="Decay window">
          {DECAY_CONFIG.WINDOW_HOURS_OPTIONS.map((hours) => (
            <button
              key={hours}
              type="button"
              aria-pressed={windowHours === hours}
              onClick={() => chooseWindow(hours)}
            >
              {hours}h
            </button>
          ))}
        </div>
      </header>
      <p className="watch-note">
        Briefings from the watch bots, newest first. Each card fades as it ages and drops off at the
        edge of the {windowHours}-hour window. The full history stays on{" "}
        <Link href="/feed">Feed</Link>. Items marked unconfirmed or unverified are flagged the way
        the bot published them.
      </p>
      <div className="watch-layout">
        <aside className="watch-side">
          <DecayCircle entries={entries} focus={filter} caption={caption} />
          <WatchChips value={filter} onChange={setFilter} counts={counts} />
        </aside>
        <section className="watch-list" aria-label="Live cards" aria-live="polite">
          {circle === null ? (
            <p className="watch-empty">Reading the clock…</p>
          ) : shown.length === 0 ? (
            <p className="watch-empty">
              {filter === "all"
                ? `Nothing inside the ${windowHours}-hour window right now.`
                : `Nothing from ${watchBot(filter).name} inside the ${windowHours}-hour window right now.`}{" "}
              Older briefings are on <Link href="/feed">Feed</Link>.
            </p>
          ) : (
            shown.map(({ item, decay }) => (
              <WatchCardView key={item.id} card={item} decay={decay} />
            ))
          )}
        </section>
      </div>
    </main>
  );
}
