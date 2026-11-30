// SPDX-License-Identifier: MIT
"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { watchBot, type WatchCard } from "../lib/watch/bots";
import { DECAY_CONFIG, hoursLabel, isWindowHours, type WindowHours } from "../lib/time-decay";
import { calendarEvents, eventsForCard, shortDate, todayET } from "../lib/watch/events";
import { DecayCircle } from "./decay-circle";
import { EventCalendar, calendarDayId } from "./event-calendar";
import { useTimeDecay } from "./use-time-decay";
import { ViewBanner } from "./view-banner";
import { WatchCardView } from "./watch-card";
import { WatchChips, countByBot, useBotFilter } from "./watch-chips";
import "./watch.css";

const WINDOW_KEY = "an-alq.relay.window";

/**
 * RELAY, live view: only cards inside the decay window, fading on the shared curve and
 * dropping off at the edge. Same data and decay module as FEED. Cards arrive as props from
 * the server page, already stripped for the public view.
 */
export function RelayLive({
  cards,
  ownerHref = null,
  ownerMode = false,
  showCalendar = false,
}: {
  cards: readonly WatchCard[];
  ownerHref?: string | null;
  ownerMode?: boolean;
  /** SHOW_EVENT_CALENDAR from the server page. False removes the panel and badges. */
  showCalendar?: boolean;
}) {
  const [windowHours, setWindowHours] = useState<WindowHours>(DECAY_CONFIG.WINDOW_HOURS);
  const [filter, setFilter] = useBotFilter();
  const { now, circle } = useTimeDecay(cards, windowHours);
  const events = useMemo(() => calendarEvents(cards, showCalendar), [cards, showCalendar]);
  // Start on the newest briefing's month (same on server and client), not the live clock.
  const [month, setMonth] = useState(() =>
    cards.reduce((max, c) => (c.publishedAt > max ? c.publishedAt : max), "").slice(0, 7),
  );
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [calOpen, setCalOpen] = useState(false);
  const today = now === null ? null : todayET(now);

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
  const liveIds = new Set(entries.map((e) => e.item.id));
  const feedBase = ownerMode ? "/owner/feed" : "/feed";
  const cardHref = (cardId: string) =>
    liveIds.has(cardId) ? `#${cardId}` : `${feedBase}#${cardId}`;
  const jumpToDay = (date: string) => {
    setSelectedDay(date);
    setMonth(date.slice(0, 7));
    setCalOpen(true);
    window.requestAnimationFrame(() =>
      document
        .getElementById(calendarDayId(date))
        ?.scrollIntoView({ block: "nearest", behavior: "smooth" }),
    );
  };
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
      <ViewBanner ownerMode={ownerMode} ownerHref={ownerHref} publicHref="/relay" />
      <p className="watch-note">
        Briefings from the watch bots, newest first. Each card fades as it ages and drops off at the
        edge of the {windowHours}-hour window. The full history stays on{" "}
        <Link href={ownerMode ? "/owner/feed" : "/feed"}>Feed</Link>. Items marked unconfirmed or
        unverified are flagged the way the bot published them.
      </p>
      <div className="watch-layout">
        <aside className="watch-side">
          <DecayCircle entries={entries} focus={filter} caption={caption} />
          <WatchChips value={filter} onChange={setFilter} counts={counts} />
          {showCalendar ? (
            <EventCalendar
              events={events}
              today={today}
              month={month}
              onMonth={setMonth}
              selected={selectedDay}
              onSelect={setSelectedDay}
              open={calOpen}
              onToggle={() => setCalOpen((v) => !v)}
              cardHref={cardHref}
            />
          ) : null}
        </aside>
        <section className="watch-list" aria-label="Live cards" aria-live="polite">
          {circle === null ? (
            <p className="watch-empty">Reading the clock…</p>
          ) : shown.length === 0 ? (
            <p className="watch-empty">
              {filter === "all"
                ? `Nothing inside the ${windowHours}-hour window right now.`
                : `Nothing from ${watchBot(filter).name} inside the ${windowHours}-hour window right now.`}{" "}
              Older briefings are on <Link href={ownerMode ? "/owner/feed" : "/feed"}>Feed</Link>.
            </p>
          ) : (
            shown.map(({ item, decay }) => (
              <WatchCardView
                key={item.id}
                card={item}
                decay={decay}
                badges={
                  showCalendar
                    ? eventsForCard(events, item.id)
                        .filter((event) => !event.approx)
                        .slice(0, 3)
                        .map((event) => ({
                          key: event.id,
                          label: shortDate(event),
                          onSelect: () => jumpToDay(event.date),
                        }))
                    : undefined
                }
              />
            ))
          )}
        </section>
      </div>
    </main>
  );
}
