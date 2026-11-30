// SPDX-License-Identifier: MIT
/**
 * Watch-bot registry and card types. Safe for client components: no briefing content here.
 * The cards themselves live in ./data.ts, which only server code may import (the public
 * pages strip personalities on the server before anything reaches the browser).
 */

export type WatchBotId = "spy" | "defense" | "materials" | "lumber" | "starlink" | "morning";

export type WatchBot = {
  id: WatchBotId;
  name: string;
  /** Chip label inside RELAY and FEED. */
  chip: string;
  /** Two-letter avatar monogram. */
  monogram: string;
  cadence: string;
};

export const WATCH_BOTS: readonly WatchBot[] = [
  {
    id: "spy",
    name: "Little Spy Bot",
    chip: "Spy",
    monogram: "LS",
    cadence: "Weekdays ~7 AM, ~12 PM, ~5 PM ET",
  },
  {
    id: "defense",
    name: "Defense Watch",
    chip: "Defense",
    monogram: "DW",
    cadence: "Daily digest",
  },
  {
    id: "materials",
    name: "Critical Materials Watch",
    chip: "Materials",
    monogram: "CM",
    cadence: "Morning briefing",
  },
  {
    id: "lumber",
    name: "Lumber Watch",
    chip: "Lumber",
    monogram: "LW",
    cadence: "Daily morning briefing",
  },
  {
    id: "starlink",
    name: "Starlink Safety Watch",
    chip: "Starlink",
    monogram: "SS",
    cadence: "Weekdays ~8:13 AM ET",
  },
  {
    id: "morning",
    name: "Morning Briefing",
    chip: "Morning",
    monogram: "MB",
    cadence: "Daily Morning Breakdown, early AM ET",
  },
];

export function watchBot(id: WatchBotId): WatchBot {
  return WATCH_BOTS.find((bot) => bot.id === id) ?? WATCH_BOTS[0]!;
}

export function isWatchBotId(value: string | null | undefined): value is WatchBotId {
  return WATCH_BOTS.some((bot) => bot.id === value);
}

export type WatchSource = { label: string; url: string };

export type WatchFlag = "unconfirmed" | "unverified-claim" | null;

export const FLAG_LABEL: Record<NonNullable<WatchFlag>, string> = {
  unconfirmed: "Unconfirmed",
  "unverified-claim": "Unverified claim",
};

export type WatchCard = {
  id: string;
  bot: WatchBotId;
  briefingId: string;
  briefingTitle: string;
  /** e.g. "Morning Global", "Daily digest". Shown after the bot name. */
  briefingLabel: string;
  /** When the briefing was delivered, ISO 8601 with the ET offset. */
  publishedAt: string;
  section: string | null;
  n: number | null;
  title: string | null;
  body: string;
  sources: WatchSource[];
  /** Text the briefing put after the source link, e.g. "(event Nov 25, 2 days old)". */
  sourceNote: string | null;
  flag: WatchFlag;
};
