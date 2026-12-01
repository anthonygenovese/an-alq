// SPDX-License-Identifier: MIT
/**
 * Watch-bot registry and card types. Safe for client components: no briefing content here.
 * The cards themselves live in ./data.ts and reach client components as props.
 */

export type WatchBotId =
  "spy" | "anq" | "defense" | "materials" | "lumber" | "starlink" | "morning" | "civic" | "redteam";

export type WatchBot = {
  id: WatchBotId;
  name: string;
  /** Chip label inside RELAY and FEED. */
  chip: string;
  /** Two-letter avatar monogram. */
  monogram: string;
  cadence: string;
  /**
   * The lock flag. A locked source never reaches the page as full cards: the server keeps it
   * out of RELAY, FEED, the decay circle, the calendar and feed.xml, and shows at most one
   * restricted teaser (see lib/watch/lumber-article.ts). There is no way to unlock from the UI.
   */
  locked: boolean;
};

export const WATCH_BOTS: readonly WatchBot[] = [
  {
    id: "spy",
    name: "Little Spy Bot",
    chip: "Spy",
    monogram: "LS",
    cadence: "Weekdays ~7 AM, ~12 PM, ~5 PM ET",
    locked: false,
  },
  {
    // The an-alq bot's own EW Watch drops (Morning Global, Midday Industry & Policy, Afternoon
    // Tech & Local). Paused after the Thu Nov 26 morning drop; resumes Mon Nov 30. Separate
    // from Little Spy Bot; same-slot, same-source pairs collapse in the All views (./dedupe.ts).
    id: "anq",
    name: "an-alq",
    chip: "an-alq",
    monogram: "AQ",
    cadence: "Weekdays ~7 AM, ~12 PM, ~5 PM ET",
    locked: false,
  },
  {
    id: "defense",
    name: "Defense Watch",
    chip: "Defense",
    monogram: "DW",
    cadence: "Daily digest",
    locked: false,
  },
  {
    id: "materials",
    name: "Critical Materials Watch",
    chip: "Materials",
    monogram: "CM",
    cadence: "Morning briefing",
    locked: false,
  },
  {
    id: "lumber",
    name: "Lumber Watch",
    chip: "Lumber",
    monogram: "LW",
    cadence: "Daily morning briefing",
    // Locked: /lumber shows a teaser only; no Lumber cards reach any page or feed.
    locked: true,
  },
  {
    id: "starlink",
    name: "Starlink Safety Watch",
    chip: "Starlink",
    monogram: "SS",
    cadence: "Weekdays ~8:13 AM ET",
    locked: false,
  },
  {
    id: "morning",
    name: "Morning Briefing",
    chip: "Morning",
    monogram: "MB",
    cadence: "Daily Morning Breakdown, early AM ET",
    locked: false,
  },
  {
    // Elected officials and public offices only. Sample cards for now (lib/watch/civic.ts).
    id: "civic",
    name: "Civic Watch",
    chip: "Civic",
    monogram: "CW",
    cadence: "Public offices · sample cards only",
    locked: false,
  },
  {
    // Source and safety reviews of RELAY updates. Not a news briefing bot.
    id: "redteam",
    name: "AN-ALQ Red Team",
    chip: "Red Team",
    monogram: "RT",
    cadence: "RELAY source & safety review",
    locked: false,
  },
];

export function watchBot(id: WatchBotId): WatchBot {
  return WATCH_BOTS.find((bot) => bot.id === id) ?? WATCH_BOTS[0]!;
}

/** True when the source is locked. Pass a bot list to test other settings. */
export function isLocked(id: WatchBotId, bots: readonly WatchBot[] = WATCH_BOTS): boolean {
  return bots.find((bot) => bot.id === id)?.locked === true;
}

/** "Little Spy Bot + an-alq" for a collapsed card, else the bot's own name. */
export function cardBotLabel(
  card: Pick<WatchCard, "bot" | "alsoBy">,
  bots: readonly WatchBot[] = WATCH_BOTS,
): string {
  const ids = card.alsoBy?.bots ?? [card.bot];
  return ids.map((id) => bots.find((b) => b.id === id)?.name ?? id).join(" + ");
}

export function isWatchBotId(value: string | null | undefined): value is WatchBotId {
  return WATCH_BOTS.some((bot) => bot.id === value);
}

export type WatchSource = { label: string; url: string };

export type WatchFlag = "unconfirmed" | "unverified-claim" | null;

/** Default "briefing". Review cards are Red Team source/safety passes, not news items. */
export type WatchCardKind = "briefing" | "red-team-review";

/** Red Team review outcome. Omit it to show no verdict text. */
export type WatchReviewVerdict = "pass" | "block";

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
  /** True for the single teaser card that stands in for a locked source. */
  restricted?: boolean;
  /** True for placeholder cards (fictional content, no real source). Shown as SAMPLE. */
  sample?: boolean;
  /**
   * Set only on a card collapsed by ./dedupe.ts: every bot that published the item, in label
   * order (Little Spy Bot first), and the ids of the original cards.
   */
  alsoBy?: { bots: WatchBotId[]; ids: string[] };
  /** Civic Watch cards only: the public office the card is about. */
  civic?: CivicDetails;
  /** Default "briefing". Review cards use their own layout and styling. */
  kind?: WatchCardKind;
  /** Non-blocking review notes, shown on red-team-review cards. */
  notes?: readonly string[];
  /** When true, the card shows an AI-written label. */
  aiWritten?: boolean;
  /** Red Team review outcome. When omitted, no verdict text is shown. */
  verdict?: WatchReviewVerdict;
};

/**
 * Coverage choice for a public office. "in": the office opted in to coverage of its public
 * statements and official schedule. "out": only the office's public record (votes, filings)
 * is shown, with a muted opted-out note.
 */
export type CivicOptIn = "in" | "out";

export type CivicDetails = {
  /** Office holder as displayed, e.g. "Council Member A. Rivera". */
  holder: string;
  /** The office, e.g. "District 4". */
  office: string;
  /** The jurisdiction, e.g. "City of Larkspur". */
  jurisdiction: string;
  optIn: CivicOptIn;
};

export const OPT_IN_LABEL: Record<CivicOptIn, string> = {
  in: "Opted in",
  out: "Opted out",
};

export const OPT_IN_NOTE: Record<CivicOptIn, string> = {
  in: "This office opted in to coverage of its public statements and official schedule.",
  out: "This office has opted out of featured coverage. Showing its public record only.",
};
