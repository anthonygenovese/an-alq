// SPDX-License-Identifier: MIT
/**
 * Collapses a Little Spy Bot card and an an-alq card that report the same item in the same drop.
 * Pure and type-only imports, so node tests, the server pages and the client can all run it.
 *
 * Rule: a "spy" card and an "anq" card collapse into one when they share
 *   1. the time slot: same ET date and same drop (morning, midday or afternoon), and
 *   2. the same normalized primary source URL (the card's first source).
 * The collapsed card keeps the earlier card's id, text, time and bot (so it counts once on
 * the circle, against that bot's per-bot cap), the union of both cards' sources (earlier
 * card's first), and the stronger flag ("unconfirmed" if either has it, then
 * "unverified-claim"). Its label reads "Little Spy Bot + an-alq".
 *
 * Only the All views (RELAY "All", the circle, FEED "All", the calendar and feed.xml) use the
 * collapsed list. Filtering to ?bot=spy or ?bot=anq shows that bot's own original cards.
 */
import type { WatchCard, WatchBotId, WatchFlag } from "./bots";

/** Bots whose drops overlap and may collapse. Label order: Little Spy Bot first. */
export const DEDUPE_BOTS: readonly WatchBotId[] = ["spy", "anq"];

export type DropSlot = "morning" | "midday" | "afternoon";

const TRACKING =
  /^(?:utm_.*|fbclid|gclid|dclid|msclkid|mc_cid|mc_eid|igshid|ref|ref_src|s|si|cmpid|ocid|smid|_hsenc|_hsmi|mkt_tok)$/i;

/** Lowercase host, no "www.", no tracking params, no hash, no trailing slash. */
export function normalizeUrl(raw: string): string {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return raw.trim().replace(/#.*$/, "").replace(/\/+$/, "");
  }
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  const params = [...url.searchParams.entries()].filter(([key]) => !TRACKING.test(key));
  const query = params.length ? `?${new URLSearchParams(params).toString()}` : "";
  const path = url.pathname.replace(/\/+$/, "");
  const port = url.port ? `:${url.port}` : "";
  return `${url.protocol.toLowerCase()}//${host}${port}${path}${query}`;
}

const ET_PARTS = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  hourCycle: "h23",
});

/** The drop a card belongs to: its briefing label first, the ET hour as a fallback. */
export function dropSlot(
  card: Pick<WatchCard, "briefingLabel" | "briefingId" | "publishedAt">,
): DropSlot {
  for (const text of [card.briefingLabel.toLowerCase(), card.briefingId.toLowerCase()]) {
    if (/morning/.test(text)) return "morning";
    if (/midday/.test(text)) return "midday";
    if (/afternoon/.test(text)) return "afternoon";
  }
  const hour = Number(
    ET_PARTS.formatToParts(new Date(card.publishedAt)).find((p) => p.type === "hour")?.value,
  );
  return hour < 10 ? "morning" : hour < 15 ? "midday" : "afternoon";
}

/** "2026-11-26/morning": the ET date and the drop. */
export function slotKey(
  card: Pick<WatchCard, "briefingLabel" | "briefingId" | "publishedAt">,
): string {
  const parts = ET_PARTS.formatToParts(new Date(card.publishedAt));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}/${dropSlot(card)}`;
}

function strongerFlag(a: WatchFlag, b: WatchFlag): WatchFlag {
  if (a === "unconfirmed" || b === "unconfirmed") return "unconfirmed";
  if (a === "unverified-claim" || b === "unverified-claim") return "unverified-claim";
  return null;
}

export function collapsePair(a: WatchCard, b: WatchCard): WatchCard {
  const [first, second] = Date.parse(a.publishedAt) <= Date.parse(b.publishedAt) ? [a, b] : [b, a];
  const seen = new Set<string>();
  const sources = [...first.sources, ...second.sources].filter((s) => {
    const key = normalizeUrl(s.url);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const bots = DEDUPE_BOTS.filter((id) => id === first.bot || id === second.bot);
  return {
    ...first,
    sources,
    flag: strongerFlag(first.flag, second.flag),
    alsoBy: { bots, ids: [first.id, second.id] },
  };
}

export type DedupeResult = { cards: WatchCard[]; pairs: [string, string][] };

/**
 * One pass over the cards: each spy card pairs with at most one anq card (the first match in
 * list order) and vice versa. Order is kept; the collapsed card takes the earlier card's place.
 */
export function dedupeWithPairs(cards: readonly WatchCard[]): DedupeResult {
  const key = (c: WatchCard) =>
    c.sources[0] ? `${slotKey(c)} ${normalizeUrl(c.sources[0].url)}` : null;
  const partner = new Map<string, WatchCard>();
  const pairs: [string, string][] = [];
  const open = new Map<string, WatchCard>();
  for (const card of cards) {
    if (!DEDUPE_BOTS.includes(card.bot) || card.restricted || card.sample) continue;
    const k = key(card);
    if (!k) continue;
    const other = open.get(k);
    if (other && other.bot !== card.bot && !partner.has(other.id)) {
      partner.set(other.id, card);
      partner.set(card.id, other);
      open.delete(k);
      pairs.push([other.id, card.id]);
    } else if (!other) {
      open.set(k, card);
    }
  }
  if (pairs.length === 0) return { cards: [...cards], pairs };
  // The merged card takes the earlier original's place; the later original is dropped.
  const byId = new Map(cards.map((c) => [c.id, c]));
  const replace = new Map<string, WatchCard>();
  const drop = new Set<string>();
  for (const [a, b] of pairs) {
    const merged = collapsePair(byId.get(a)!, byId.get(b)!);
    replace.set(merged.id, merged);
    drop.add(merged.id === a ? b : a);
  }
  return {
    cards: cards.filter((c) => !drop.has(c.id)).map((c) => replace.get(c.id) ?? c),
    pairs,
  };
}

/** The All-view list: same-slot, same-source spy/anq pairs collapsed into one card. */
export function dedupeCards(cards: readonly WatchCard[]): WatchCard[] {
  return dedupeWithPairs(cards).cards;
}

/** What a view shows: the collapsed list for "all", a bot's own original cards otherwise. */
export function viewCards(cards: readonly WatchCard[], filter: WatchBotId | "all"): WatchCard[] {
  return filter === "all" ? dedupeCards(cards) : cards.filter((c) => c.bot === filter);
}
