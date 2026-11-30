// SPDX-License-Identifier: MIT
import assert from "node:assert/strict";
import test from "node:test";
import type { WatchCard } from "../lib/watch/bots.ts";
import { WATCH_CARDS } from "../lib/watch/data.ts";
import {
  UPCOMING_DAYS,
  calendarEvents,
  deriveEvents,
  eventsForCard,
  inferYear,
  parseDates,
  shortDate,
} from "../lib/watch/events.ts";
import { SHOW_EVENT_CALENDAR } from "../lib/watch/public-config.ts";

const REF = "2026-11-29";
const dates = (text: string, ref = REF) =>
  parseDates(text, ref).map((d) => `${d.date}${d.approx ? "~" : ""}`);

test("year inference uses the briefing's own date", () => {
  assert.equal(inferYear(12, 1, REF), 2026, "upcoming this year");
  assert.equal(inferYear(1, 27, REF), 2027, "upcoming next year");
  assert.equal(inferYear(11, 13, REF), 2026, "recent past");
  assert.equal(inferYear(5, 13, REF), 2026, "too far ahead reads as past");
  assert.equal(inferYear(1, 27, "2026-03-01"), 2026, "Jan in a March briefing is past");
  assert.equal(UPCOMING_DAYS, 135);
});

test("exact dates: abbreviations, full names, ordinals, years, ranges", () => {
  assert.deepEqual(dates("comments due Dec 1"), ["2026-12-01"]);
  assert.deepEqual(dates("hearing Dec. 7th"), ["2026-12-07"]);
  assert.deepEqual(dates("due December 1, and Jan 15, 2028"), ["2026-12-01", "2028-01-15"]);
  const range = parseDates("bursts on Nov 21–22", REF)[0]!;
  assert.equal(range.date, "2026-11-21");
  assert.equal(range.endDate, "2026-11-22");
  assert.equal(shortDate(range), "Nov 21–22");
});

test("approx only with a month and a written year; vague phrases skipped", () => {
  assert.deepEqual(dates("launch by March 2027"), ["2027-03-01~"]);
  assert.deepEqual(dates("through November 2027"), ["2027-11-01~"]);
  assert.deepEqual(dates("since mid-November"), []);
  assert.deepEqual(dates("next month, tomorrow, Tuesday, in 2028"), []);
  assert.deepEqual(dates("it may 5 times"), [], "lowercase may is not a month");
  assert.deepEqual(dates("Feb 30"), [], "impossible day");
  assert.equal(shortDate(parseDates("by March 2027", REF)[0]!), "~Mar 2027");
});

function card(partial: Partial<WatchCard>): WatchCard {
  return {
    id: "t-1",
    bot: "defense",
    briefingId: "t",
    briefingTitle: "T",
    briefingLabel: "Daily digest",
    publishedAt: "2026-11-29T10:10:00-05:00",
    section: null,
    n: null,
    title: null,
    body: "",
    sources: [{ label: "Src", url: "https://example.org/a" }],
    sourceNote: null,
    flag: null,
    ...partial,
  };
}

test("events link back to their card and source, and inherit the card's flag", () => {
  const events = deriveEvents([
    card({ id: "a", body: "Comments are due Dec 1. Also Dec 1 again." }),
    card({ id: "b", body: "Reports say Dec 11, unconfirmed.", flag: "unconfirmed" }),
  ]);
  assert.equal(events.length, 2, "one event per card per date");
  assert.deepEqual(
    eventsForCard(events, "a").map((e) => e.date),
    ["2026-12-01"],
  );
  const b = eventsForCard(events, "b")[0]!;
  assert.equal(b.cardId, "b");
  assert.equal(b.sourceUrl, "https://example.org/a");
  assert.equal(b.unconfirmed, true);
  assert.equal(events[0]!.label, "Comments are due Dec 1.");
});

test("events come from the data layer without changing it", () => {
  const before = structuredClone(WATCH_CARDS);
  const events = deriveEvents(WATCH_CARDS);
  assert.deepEqual(WATCH_CARDS, before);
  const ids = new Set(WATCH_CARDS.map((c) => c.id));
  for (const event of events) assert.ok(ids.has(event.cardId), event.id);
  const keyDates = events.map((e) => e.date);
  for (const d of ["2026-12-01", "2026-12-07", "2026-12-11", "2027-01-27"])
    assert.ok(keyDates.includes(d), d);
});

test("event text is the card text as reported", () => {
  const events = deriveEvents(WATCH_CARDS);
  const bodies = new Map(WATCH_CARDS.map((c) => [c.id, c.body]));
  const dome = events.find((e) => e.date === "2026-12-11");
  assert.ok(dome, "Dec 11 Golden Dome deadline from the Defense card");
  assert.ok(bodies.get(dome.cardId)?.includes("Dec 11"));
  for (const e of events) assert.ok(e.label.length > 0 && bodies.has(e.cardId), e.id);
});

test("flag: calendar on by default; off means no events and no badges", () => {
  assert.equal(SHOW_EVENT_CALENDAR, true);
  assert.equal(calendarEvents(WATCH_CARDS, false).length, 0);
  assert.ok(calendarEvents(WATCH_CARDS, true).length > 10);
});
