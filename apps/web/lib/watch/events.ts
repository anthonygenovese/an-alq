// SPDX-License-Identifier: MIT
/**
 * Calendar events derived from watch cards. Pure and deterministic: no network, no clock.
 * Events are computed from whatever cards are passed in, using the card text as reported.
 * The source data is never written to.
 *
 * Parser rules
 * 1. Exact dates: a capitalised month name or abbreviation ("Dec", "Dec.", "December") followed
 *    by a day 1-31, optional ordinal ("1st") and optional year (", 2027" or " 2027").
 *    Ranges like "Nov 21–22" keep the first day and record the last day.
 * 2. Approximate dates need a written year: "early|mid|late <Month> <year>" or
 *    "by|in|until|through <Month> <year>". They are month-level, flagged approx, never get a day.
 *    "mid-November" with no year is skipped.
 * 3. Year inference when no year is written: if the date falls within 135 days after the
 *    briefing's own day it is upcoming (that year or the next); otherwise it is the most recent
 *    past occurrence. "Jan 27" in a Nov 2026 briefing is Jan 27, 2027; "May 13" is May 13, 2026.
 * 4. Skipped: weekdays alone ("Tuesday"), relative phrases ("next month", "tomorrow"), bare
 *    years ("in 2028"), lowercase "may", and impossible days (Feb 30).
 * 5. An event is unconfirmed when its card is flagged (unconfirmed or unverified claim).
 */
import type { WatchBotId, WatchCard, WatchFlag } from "./bots";

const MONTHS: Record<string, number> = {
  Jan: 1,
  January: 1,
  Feb: 2,
  February: 2,
  Mar: 3,
  March: 3,
  Apr: 4,
  April: 4,
  May: 5,
  Jun: 6,
  June: 6,
  Jul: 7,
  July: 7,
  Aug: 8,
  August: 8,
  Sep: 9,
  Sept: 9,
  September: 9,
  Oct: 10,
  October: 10,
  Nov: 11,
  November: 11,
  Dec: 12,
  December: 12,
};
const MONTH_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const MONTH_ALT =
  "January|February|March|April|June|July|August|September|October|November|December|Sept|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec";

const EXACT = new RegExp(
  `\\b(${MONTH_ALT})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:\\s*[–-]\\s*(\\d{1,2}))?(?!\\d)(?:,?\\s+(\\d{4}))?`,
  "g",
);
const APPROX = new RegExp(
  `\\b(?:(early|mid|late)[- ](${MONTH_ALT})\\s+(\\d{4})|(?:by|in|until|through)\\s+(${MONTH_ALT})\\s+(\\d{4}))\\b`,
  "g",
);

export type ParsedDate = {
  /** YYYY-MM-DD. For approx dates, the first of the month. */
  date: string;
  endDate: string | null;
  approx: boolean;
  /** The text that matched, e.g. "Dec 1" or "by March 2027". */
  match: string;
  index: number;
};

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

function dayNumber(date: string): number {
  return Date.parse(`${date}T00:00:00Z`) / 86_400_000;
}

/** How far ahead an undated-year mention may point before it is read as a past date. */
export const UPCOMING_DAYS = 135;

/** Upcoming if within UPCOMING_DAYS after the reference day, else the latest past occurrence. */
export function inferYear(month: number, day: number, reference: string): number {
  const refYear = Number(reference.slice(0, 4));
  const ref = dayNumber(reference);
  for (const year of [refYear, refYear + 1]) {
    const gap = dayNumber(iso(year, month, Math.min(day, daysInMonth(year, month)))) - ref;
    if (gap >= 0 && gap <= UPCOMING_DAYS) return year;
  }
  for (const year of [refYear, refYear - 1]) {
    const gap = dayNumber(iso(year, month, Math.min(day, daysInMonth(year, month)))) - ref;
    if (gap < 0) return year;
  }
  return refYear;
}

/** All explicit dates in `text`, relative to `reference` (YYYY-MM-DD, the briefing's day). */
export function parseDates(text: string, reference: string): ParsedDate[] {
  const found: ParsedDate[] = [];
  for (const m of text.matchAll(EXACT)) {
    const month = MONTHS[m[1]!]!;
    const day = Number(m[2]);
    const year = m[4] ? Number(m[4]) : inferYear(month, day, reference);
    if (day < 1 || day > daysInMonth(year, month)) continue;
    const end = m[3] ? Number(m[3]) : null;
    found.push({
      date: iso(year, month, day),
      endDate: end && end > day && end <= daysInMonth(year, month) ? iso(year, month, end) : null,
      approx: false,
      match: m[0],
      index: m.index ?? 0,
    });
  }
  for (const m of text.matchAll(APPROX)) {
    const monthName = m[2] ?? m[4]!;
    const month = MONTHS[monthName]!;
    const year = Number(m[3] ?? m[5]);
    found.push({
      date: iso(year, month, 1),
      endDate: null,
      approx: true,
      match: m[0],
      index: m.index ?? 0,
    });
  }
  return found.sort((a, b) => a.index - b.index);
}

export type WatchEvent = {
  id: string;
  date: string;
  endDate: string | null;
  approx: boolean;
  /** The sentence the date came from, as written on the card. */
  label: string;
  match: string;
  bot: WatchBotId;
  cardId: string;
  sourceUrl: string | null;
  sourceLabel: string | null;
  unconfirmed: boolean;
  flag: WatchFlag;
  /** True when the card is a placeholder (sample) card. */
  sample: boolean;
};

function sentenceAround(text: string, index: number): string {
  const starts = [...text.slice(0, index).matchAll(/(?<!\b[A-Z])[.!?]\s+(?=[A-Z0-9"“(])/g)];
  const last = starts.at(-1);
  const start = last ? (last.index ?? 0) + last[0].length : 0;
  const rest = text.slice(index);
  const stop = rest.search(/(?<!\b[A-Z])[.!?](\s|$)/);
  const end = stop === -1 ? text.length : index + stop + 1;
  const sentence = text.slice(start, end).trim();
  return sentence.length > 160 ? `${sentence.slice(0, 157).trimEnd()}…` : sentence;
}

/** Events from every card, sorted by date then card order. One event per card per date. */
export function deriveEvents(cards: readonly WatchCard[]): WatchEvent[] {
  const events: WatchEvent[] = [];
  cards.forEach((card) => {
    // A restricted teaser stands in for a locked source: its dates stay off the calendar.
    if (card.restricted) return;
    const reference = card.publishedAt.slice(0, 10);
    const seen = new Set<string>();
    const fields = [card.title, card.body, card.sourceNote].filter((f): f is string => Boolean(f));
    for (const field of fields) {
      for (const parsed of parseDates(field, reference)) {
        const key = `${parsed.date}${parsed.approx ? "~" : ""}`;
        if (seen.has(key)) continue;
        seen.add(key);
        events.push({
          id: `${card.id}@${key}`,
          date: parsed.date,
          endDate: parsed.endDate,
          approx: parsed.approx,
          label: sentenceAround(field, parsed.index),
          match: parsed.match,
          bot: card.bot,
          cardId: card.id,
          sourceUrl: card.sources[0]?.url ?? null,
          sourceLabel: card.sources[0]?.label ?? null,
          unconfirmed: card.flag !== null,
          flag: card.flag,
          sample: card.sample === true,
        });
      }
    }
  });
  const index = new Map(cards.map((card, i) => [card.id, i]));
  return events.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      Number(a.approx) - Number(b.approx) ||
      (index.get(a.cardId) ?? 0) - (index.get(b.cardId) ?? 0),
  );
}

/** The flag gate: no events at all when the calendar is switched off. */
export function calendarEvents(cards: readonly WatchCard[], enabled: boolean): WatchEvent[] {
  return enabled ? deriveEvents(cards) : [];
}

/** Events for one card, for its date badges. */
export function eventsForCard(events: readonly WatchEvent[], cardId: string): WatchEvent[] {
  return events.filter((event) => event.cardId === cardId);
}

export function shortDate(event: Pick<WatchEvent, "date" | "endDate" | "approx">): string {
  const [y, m, d] = event.date.split("-").map(Number) as [number, number, number];
  const month = MONTH_SHORT[m - 1]!;
  if (event.approx) return `~${month} ${y}`;
  const end = event.endDate ? `–${Number(event.endDate.slice(8))}` : "";
  return `${month} ${d}${end}`;
}

/** Today's date in ET as YYYY-MM-DD. */
export function todayET(now: number): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(now));
  return parts;
}
