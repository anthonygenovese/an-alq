// SPDX-License-Identifier: MIT
/**
 * The X-source watch list: the one config for public X accounts the watch bots report on.
 * Everything that depends on these accounts reads from here:
 *
 *  - Disclaimer. A card that names a listed account (display name, alias or handle) or links
 *    to it on x.com gets X_ACCOUNT_DISCLAIMER on the site and in feed.xml. Nothing is set by
 *    hand on cards.
 *  - Auto-stop. Each source has a status. Only `active` sources produce cards: a card whose
 *    listed accounts are all inactive is left out of RELAY, FEED, the calendar and feed.xml.
 *    The test for inclusion is X's own allowance: if X still serves the account publicly and it
 *    posts, it stays; if X suspends or removes it, or it goes private or quiet, it drops.
 *
 * The site is a static snapshot and makes no X API calls. statusFromLookup() and
 * lookupFromXUser() are pure so a future data-refresh step (the job that regenerates
 * lib/watch/data.ts) can look each handle up, map the result, and write the new status and
 * lastSeen back into X_SOURCES. The next build then drops inactive accounts with no manual
 * removal.
 *
 * No imports, so pages, feed.xml and node tests all run the same code.
 */

export type XSourceStatus = "active" | "dark" | "suspended" | "removed";

export type XSource = {
  id: string;
  /** Primary X handle, without "@". Only this handle counts as the source. */
  handle: string;
  displayName: string;
  /** The briefing section this account is reported under. */
  group: string;
  /** Other names the briefings use for the account. Matched as whole words, any case. */
  aliases: readonly string[];
  status: XSourceStatus;
  /** ET date (YYYY-MM-DD) of the account's latest post seen at the last check. */
  lastSeen?: string;
  /** ET date of the last lookup. */
  lastChecked?: string;
};

/** Shown on cards about listed accounts and appended to their feed.xml items, word for word. */
export const X_ACCOUNT_DISCLAIMER =
  "Reporting on public X posts. Not affiliated with or endorsed by these accounts.";

/** An account with no post in this many days counts as dark. */
export const DARK_AFTER_DAYS = 30;

/**
 * The one list. Statuses come from a single X user lookup on 2026-11-29 (about 9:45 PM ET).
 * "Associates" are only accounts the bots' sourced briefings name or link next to the main
 * account; none have been named for Jake Lang so far, so none are listed. Handles are never
 * guessed.
 */
export const X_SOURCES: readonly XSource[] = [
  {
    id: "zack-x",
    handle: "GDaddyzs",
    displayName: "Zack X",
    group: "Zack X and Associates",
    aliases: ["Zak X", "Zach X"],
    status: "active",
    lastSeen: "2026-11-29",
    lastChecked: "2026-11-29",
  },
  {
    id: "chud-the-builder",
    handle: "chudthebuilder",
    displayName: "Chud the Builder",
    group: "Dalton (aka Death, Death-Early, Chud the Builder)",
    aliases: ["ChudTheBuilder", "Dalton Eatherly", "Dalton", "Death-Early"],
    status: "active",
    lastSeen: "2026-11-29",
    lastChecked: "2026-11-29",
  },
  {
    id: "nick-shirley",
    handle: "nickshirleyy",
    displayName: "Nick Shirley",
    group: "Nick Shirley and Associates",
    aliases: [],
    status: "active",
    lastSeen: "2026-11-29",
    lastChecked: "2026-11-29",
  },
  {
    id: "jake-lang",
    handle: "JakeLang",
    displayName: "Jake Lang",
    group: "Jake Lang & ““Associates””",
    aliases: [],
    status: "active",
    lastSeen: "2026-11-29",
    lastChecked: "2026-11-29",
  },
  {
    // Primary account only. The older @frojax_ is suspended by X and is not a source.
    id: "frojax",
    handle: "_FroJax",
    displayName: "FroJax",
    group: "FroJax",
    aliases: [],
    status: "active",
    lastSeen: "2026-11-29",
    lastChecked: "2026-11-29",
  },
];

// ---- Status from an X account lookup (for the data-refresh step) ----

/** What a lookup of one handle found, reduced to what decides the status. */
export type XLookupResult =
  | { kind: "not-found" }
  | { kind: "suspended" }
  | { kind: "found"; protected: boolean; lastPostAt: string | null };

/**
 * Maps a lookup to a status. Not found = removed, suspended = suspended, protected or no post
 * within `darkAfterDays` (or no posts at all) = dark, otherwise active. Every non-active
 * status stops the account producing cards.
 */
export function statusFromLookup(
  result: XLookupResult,
  now: Date,
  darkAfterDays: number = DARK_AFTER_DAYS,
): { status: XSourceStatus; lastSeen?: string } {
  if (result.kind === "not-found") return { status: "removed" };
  if (result.kind === "suspended") return { status: "suspended" };
  const lastSeen = result.lastPostAt ? etDate(new Date(result.lastPostAt)) : undefined;
  const withSeen = (status: XSourceStatus) => (lastSeen ? { status, lastSeen } : { status });
  if (result.protected || !result.lastPostAt) return withSeen("dark");
  const idleDays = (now.getTime() - Date.parse(result.lastPostAt)) / 86_400_000;
  return withSeen(idleDays > darkAfterDays ? "dark" : "active");
}

/**
 * Reads an X API v2 users-by-username response (user.fields protected, expansions
 * most_recent_post_id, post.fields created_at) into an XLookupResult for one handle.
 */
export function lookupFromXUser(
  response: {
    data?: { username: string; protected?: boolean; most_recent_post_id?: string }[];
    includes?: { posts?: { id: string; created_at?: string }[] };
    errors?: { value?: string; detail?: string; title?: string }[];
  },
  handle: string,
): XLookupResult {
  const same = (a: string | undefined) => a?.toLowerCase() === handle.toLowerCase();
  const user = response.data?.find((u) => same(u.username));
  if (user) {
    const post = response.includes?.posts?.find((p) => p.id === user.most_recent_post_id);
    return {
      kind: "found",
      protected: user.protected === true,
      lastPostAt: post?.created_at ?? null,
    };
  }
  const error = response.errors?.find((e) => same(e.value));
  if (error && /suspend/i.test(`${error.detail ?? ""} ${error.title ?? ""}`))
    return { kind: "suspended" };
  return { kind: "not-found" };
}

const ET_DATE = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function etDate(date: Date): string {
  return ET_DATE.format(date);
}

// ---- Cards ----

export type SourceCard = {
  section: string | null;
  title: string | null;
  body: string;
  sources: readonly { label: string; url: string }[];
  sourceNote: string | null;
};

const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function matchers(source: XSource) {
  const names = [source.displayName, source.handle, ...source.aliases].map(escape).join("|");
  return {
    text: new RegExp(`(?<![\\p{L}\\p{N}_])@?(?:${names})(?![\\p{L}\\p{N}_])`, "iu"),
    url: new RegExp(`(?:x|twitter)\\.com/${escape(source.handle)}(?![A-Za-z0-9_])`, "i"),
  };
}

/** Listed sources a card reports on: named in its text or linked on x.com. */
export function sourcesForCard(
  card: SourceCard,
  sources: readonly XSource[] = X_SOURCES,
): XSource[] {
  const text = [
    card.section,
    card.title,
    card.body,
    card.sourceNote,
    ...card.sources.map((s) => s.label),
  ]
    .filter(Boolean)
    .join("\n");
  return sources.filter((source) => {
    const m = matchers(source);
    return m.text.test(text) || card.sources.some((s) => m.url.test(s.url));
  });
}

/** True when the card reports on any listed account. */
export function needsDisclaimer(
  card: SourceCard,
  sources: readonly XSource[] = X_SOURCES,
): boolean {
  return sourcesForCard(card, sources).length > 0;
}

/** The disclaimer line for a card, or null. Used by the card view and feed.xml. */
export function disclaimerFor(
  card: SourceCard,
  sources: readonly XSource[] = X_SOURCES,
): string | null {
  return needsDisclaimer(card, sources) ? X_ACCOUNT_DISCLAIMER : null;
}

/**
 * Cards to publish. A card that reports on listed accounts is kept only while at least one
 * of them is active; every other card passes through. Never mutates the input.
 */
export function cardsForActiveSources<T extends SourceCard>(
  cards: readonly T[],
  sources: readonly XSource[] = X_SOURCES,
): T[] {
  return cards.filter((card) => {
    const matched = sourcesForCard(card, sources);
    return matched.length === 0 || matched.some((s) => s.status === "active");
  });
}
