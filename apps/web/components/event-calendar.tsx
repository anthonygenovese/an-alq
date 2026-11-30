// SPDX-License-Identifier: MIT
"use client";

import Link from "next/link";
import { useState } from "react";
import { FLAG_LABEL, watchBot } from "../lib/watch/bots";
import { shortDate, type WatchEvent } from "../lib/watch/events";

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];
const MONTH_LONG = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const pad = (n: number) => String(n).padStart(2, "0");

function monthCells(month: string): (string | null)[] {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  // Always 6 weeks so the panel never changes height between months.
  return Array.from({ length: 42 }, (_, i) => {
    const day = i - first + 1;
    return day >= 1 && day <= days ? `${y}-${pad(m)}-${pad(day)}` : null;
  });
}

function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
}

export function calendarDayId(date: string): string {
  return `cal-${date}`;
}

/**
 * Dated events pulled from the watch cards. Selecting a day lists its events; each links back
 * to its card and the card's source. On phones the panel sits behind a toggle.
 */
export function EventCalendar({
  events,
  today,
  month,
  onMonth,
  selected,
  onSelect,
  open,
  onToggle,
  cardHref,
}: {
  events: readonly WatchEvent[];
  today: string | null;
  month: string;
  onMonth: (month: string) => void;
  selected: string | null;
  onSelect: (date: string | null) => void;
  open: boolean;
  onToggle: () => void;
  cardHref: (cardId: string) => string;
}) {
  const [showPast, setShowPast] = useState(false);
  const byDay = new Map<string, WatchEvent[]>();
  for (const event of events) {
    if (event.approx) continue;
    const list = byDay.get(event.date) ?? [];
    list.push(event);
    byDay.set(event.date, list);
  }
  const [y, m] = month.split("-").map(Number) as [number, number];
  const pivot = today ?? `${month}-01`;
  const listed = selected
    ? events.filter((e) => !e.approx && e.date === selected)
    : events.filter((e) => (showPast ? e.date < pivot && !e.approx : e.date >= pivot || e.approx));

  return (
    <section className={`event-cal${open ? " is-open" : ""}`} aria-label="Event calendar">
      <button
        type="button"
        className="event-cal-toggle"
        aria-expanded={open}
        aria-controls="event-cal-body"
        onClick={onToggle}
      >
        Calendar · {events.length} dated {events.length === 1 ? "event" : "events"}
      </button>
      <div className="event-cal-body" id="event-cal-body">
        <div className="event-cal-head">
          <button
            type="button"
            onClick={() => onMonth(shiftMonth(month, -1))}
            aria-label="Previous month"
          >
            ‹
          </button>
          <p>
            {MONTH_LONG[m - 1]} {y}
          </p>
          <button
            type="button"
            onClick={() => onMonth(shiftMonth(month, 1))}
            aria-label="Next month"
          >
            ›
          </button>
        </div>
        <div className="event-cal-grid" role="grid" aria-label={`${MONTH_LONG[m - 1]} ${y}`}>
          {WEEKDAYS.map((d, i) => (
            <span key={`w${i}`} className="event-cal-wd" aria-hidden="true">
              {d}
            </span>
          ))}
          {monthCells(month).map((date, i) => {
            if (!date) return <span key={`e${i}`} className="event-cal-empty" />;
            const dayEvents = byDay.get(date) ?? [];
            const classes = [
              "event-cal-day",
              dayEvents.length ? `has-events bot-${dayEvents[0]!.bot}` : "",
              date === today ? "is-today" : "",
              date === selected ? "is-selected" : "",
            ]
              .filter(Boolean)
              .join(" ");
            return dayEvents.length ? (
              <button
                key={date}
                id={calendarDayId(date)}
                type="button"
                className={classes}
                aria-pressed={date === selected}
                aria-label={`${date}: ${dayEvents.length} ${dayEvents.length === 1 ? "event" : "events"}`}
                onClick={() => onSelect(date === selected ? null : date)}
              >
                {Number(date.slice(8))}
              </button>
            ) : (
              <span key={date} className={classes}>
                {Number(date.slice(8))}
              </span>
            );
          })}
        </div>
        <div className="event-cal-list-head">
          <p>
            {selected
              ? `Events on ${shortDate({ date: selected, endDate: null, approx: false })}`
              : showPast
                ? "Earlier"
                : "Coming up"}
          </p>
          {selected ? (
            <button type="button" className="event-cal-link" onClick={() => onSelect(null)}>
              Clear
            </button>
          ) : (
            <button type="button" className="event-cal-link" onClick={() => setShowPast((v) => !v)}>
              {showPast ? "Coming up" : "Earlier"}
            </button>
          )}
        </div>
        <ul className="event-cal-list">
          {listed.length === 0 ? <li className="event-cal-none">No dated events here.</li> : null}
          {listed.map((event) => (
            <li key={event.id} className={`event-cal-item bot-${event.bot}`}>
              <p className="event-cal-when">
                <strong>{shortDate(event)}</strong>
                {event.approx ? <span> · approx</span> : null}
                {event.sample ? <span className="watch-sample-tag"> · Sample</span> : null}
                <span> · {watchBot(event.bot).name}</span>
              </p>
              {event.flag ? (
                <p className={`watch-flag flag-${event.flag}`}>{FLAG_LABEL[event.flag]}</p>
              ) : null}
              <p className="event-cal-label">{event.label}</p>
              <p className="event-cal-links">
                <Link href={cardHref(event.cardId)}>Card</Link>
                {event.sourceUrl ? (
                  <a href={event.sourceUrl} target="_blank" rel="noopener noreferrer">
                    {event.sourceLabel ?? "Source"}
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                ) : null}
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
