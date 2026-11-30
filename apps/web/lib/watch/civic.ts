// SPDX-License-Identifier: MIT
/**
 * Civic Watch: elected officials and public offices only. Same card shape, decay circle, caps
 * and calendar as every other source.
 *
 * Everything here is SAMPLE content: fictional officials, fictional offices and fictional
 * jurisdictions, no real politicians and no real sources (cards carry no source links). Each
 * card is marked `sample: true` and says so in its text.
 *
 * Dates are relative to `now`. Pages and feed.xml are static, so `now` is the build time: the
 * cards are a few hours old at build, sit inside RELAY's 24-hour window, and fade and drop off
 * on the shared curve like any card unless the site is rebuilt. Sample meeting dates fall in
 * the next 7 days so they land on the calendar as upcoming.
 */
import type { CivicDetails, WatchCard } from "./bots";

/** An X account slot for a public office, for later use. */
export type CivicXSource = {
  handle: string;
  displayName: string;
  office: string;
  jurisdiction: string;
};

/**
 * Intentionally empty. No X-sourced accounts feed Civic Watch for now, and nothing reads cards
 * from this list. Leave it empty until Geno approves specific offices.
 */
export const CIVIC_X_SOURCES: readonly CivicXSource[] = [];

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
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

const ET_PARTS = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
  timeZoneName: "shortOffset",
});

function etParts(date: Date): Record<string, string> {
  return Object.fromEntries(ET_PARTS.formatToParts(date).map((p) => [p.type, p.value]));
}

/** ISO 8601 with the ET offset, e.g. 2026-11-29T21:00:00-05:00 (minutes rounded down). */
export function etIso(date: Date): string {
  const p = etParts(date);
  const m = /GMT([+-])(\d{1,2})(?::(\d{2}))?/.exec(p.timeZoneName ?? "");
  const offset = m ? `${m[1]}${m[2]!.padStart(2, "0")}:${m[3] ?? "00"}` : "-05:00";
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00${offset}`;
}

/** "Dec 3" for a date in ET. */
function etDay(date: Date): string {
  const p = etParts(date);
  return `${MONTH_SHORT[Number(p.month) - 1]} ${Number(p.day)}`;
}

type Sample = {
  key: string;
  hoursAgo: number;
  civic: CivicDetails;
  title: string;
  body: (dates: { in3: string; in5: string }) => string;
};

const SAMPLES: readonly Sample[] = [
  {
    key: "rivera",
    hoursAgo: 1,
    civic: {
      holder: "Council Member A. Rivera (sample)",
      office: "District 4",
      jurisdiction: "City of Larkspur (fictional)",
      optIn: "in",
    },
    title: "Sample: public statement and official schedule",
    body: ({ in3 }) =>
      `Sample statement: the office posted a placeholder note supporting a study of new park lighting. Sample schedule: the Larkspur City Council regular meeting is ${in3}. Placeholder text, not a real statement or meeting.`,
  },
  {
    key: "okafor",
    hoursAgo: 3,
    civic: {
      holder: "Mayor J. Okafor (sample)",
      office: "Office of the Mayor",
      jurisdiction: "Town of Brightwater (fictional)",
      optIn: "in",
    },
    title: "Sample: official schedule",
    body: ({ in5 }) =>
      `Sample schedule: a town hall listening session on the placeholder budget is ${in5}. Placeholder text, not a real event.`,
  },
  {
    key: "castellan",
    hoursAgo: 5,
    civic: {
      holder: "Assembly Member R. Castellan (sample)",
      office: "12th Assembly District",
      jurisdiction: "State of Westmarch (fictional)",
      optIn: "out",
    },
    title: "Public record only (sample)",
    body: () =>
      "Sample public record: voted yes on placeholder bill AB 0000 and filed a sample quarterly finance report. Placeholder text, not a real vote or filing.",
  },
  {
    key: "eastvale-clerk",
    hoursAgo: 7,
    civic: {
      holder: "County Clerk (sample)",
      office: "Office of the County Clerk",
      jurisdiction: "Eastvale County (fictional)",
      optIn: "out",
    },
    title: "Public record only (sample)",
    body: () =>
      "Sample public record: no new filings this week. Placeholder text, not a real record.",
  },
];

/** The sample Civic Watch cards, dated relative to `now` (the build time on the site). */
export function civicSampleCards(now: Date = new Date()): WatchCard[] {
  const t = now.getTime();
  const dates = { in3: etDay(new Date(t + 3 * DAY)), in5: etDay(new Date(t + 5 * DAY)) };
  return SAMPLES.map((s) => {
    const publishedAt = etIso(new Date(t - s.hoursAgo * HOUR));
    return {
      id: `civic-sample-${s.key}`,
      bot: "civic",
      briefingId: `civic-sample-${publishedAt.slice(0, 10)}`,
      briefingTitle: "Civic Watch · Public offices (sample)",
      briefingLabel: "Public offices",
      publishedAt,
      section: null,
      n: null,
      title: s.title,
      body: s.body(dates),
      sources: [],
      sourceNote: "Placeholder card: fictional office, no real source.",
      flag: null,
      sample: true,
      civic: s.civic,
    };
  });
}
