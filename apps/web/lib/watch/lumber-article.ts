// SPDX-License-Identifier: MIT
/**
 * SERVER ONLY. Lumber Watch as an editorial feature story, built from the real Lumber cards
 * and their real sources, plus the restricted teaser used while the source is locked.
 *
 * Article: the newest "Top story" card leads; the rest are grouped by the card's own topic
 * (section, else title), oldest first within a group, with "Coming up" last. Card text is used
 * as published except for three light edits for flow: a leading "Nothing new. " is dropped,
 * "(see the top story)" is dropped, and a leading "Yesterday, Nov 27," becomes "On Nov 27,".
 * Every source becomes a numbered note. No quotes, facts, figures or sources are added.
 *
 * Teaser (locked): the headline, the deck and an opening cut on the server at a sentence
 * boundary to at most TEASER_MAX_CHARS. Only these strings are passed on. The headline and deck
 * below are written by hand from facts in the cited cards and must not name the companies
 * the briefings describe as Geno's employers or address him; the opening falls back to the next
 * clean paragraph if the lead ever does. No imports beyond types, so node tests run it directly.
 */
import type { WatchBot, WatchCard, WatchFlag } from "./bots";

export const TEASER_MAX_CHARS = 300;

/** Never in any teaser string: the employers named in Lumber briefings, and Geno himself. */
export const TEASER_BLOCKED = /\b(?:FEA|J\.\s?D\.\s?Irving|Irving|Schwaiger|Geno)\b/i;

/** Copy for the locked /lumber page. */
export const LUMBER_LOCK_COPY = {
  disclaimer: "Lumber Watch is a restricted briefing. The full story is not publicly available.",
  popup: "You don't have access to this story.",
  close: "Close",
  badge: "Restricted",
} as const;

/** Hand-written headline and deck. Every fact traces to the listed card ids. */
export const LUMBER_EDITORIAL = {
  headline:
    "Canada's forestry leader says softwood duties are up 45% as an interim deal is eyed at the G20",
  deck: "The Forest Products Association of Canada counts about 3,000 forestry jobs lost over two years, while Canadian SPF still faces about 34.7% combined and a possible Canada-US interim deal at the G20 in Miami on Dec 14 and 15 is not final.",
  from: ["lumber-2026-12-09-3", "lumber-2026-12-08-5"],
} as const;

export type ArticleNote = { n: number; label: string; url: string };
export type ArticleParagraph = { cardId: string; text: string; notes: number[]; flag: WatchFlag };
export type ArticleSection = { heading: string | null; paragraphs: ArticleParagraph[] };
export type LumberArticle = {
  headline: string;
  deck: string;
  byline: string;
  dateline: string;
  sections: ArticleSection[];
  notes: ArticleNote[];
  cardIds: string[];
};
export type LumberTeaser = {
  headline: string;
  deck: string;
  lede: string;
  byline: string;
  dateline: string;
};

const HEADINGS: Record<string, string> = { USA: "United States" };
const ORDER = ["Canada", "USA", "Germany", "Uganda and East Africa"];

function edit(text: string): string {
  return text
    .replace(/^Nothing new\.\s+/, "")
    .replace(/\s*\(see the top story\)/, "")
    .replace(/^Yesterday, ([A-Z][a-z]{2,8} \d{1,2}),/, "On $1,")
    .trim();
}

const DAY = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  month: "short",
  day: "numeric",
  year: "numeric",
});
const SHORT = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  month: "short",
  day: "numeric",
});

function dateline(cards: readonly WatchCard[]): string {
  const times = cards.map((c) => Date.parse(c.publishedAt)).sort((a, b) => a - b);
  if (times.length === 0) return "";
  const first = SHORT.format(times[0]!);
  const last = DAY.format(times.at(-1)!);
  return first === SHORT.format(times.at(-1)!)
    ? last
    : `${last} · from briefings ${first}–${SHORT.format(times.at(-1)!)}`;
}

/** The full feature story. Only Lumber cards are used; anything else is ignored. */
export function buildLumberArticle(input: readonly WatchCard[]): LumberArticle {
  const cards = input
    .filter((c) => c.bot === "lumber")
    .sort((a, b) => Date.parse(a.publishedAt) - Date.parse(b.publishedAt));
  const notes: ArticleNote[] = [];
  const noteFor = (label: string, url: string) => {
    const found = notes.find((n) => n.url === url);
    if (found) return found.n;
    notes.push({ n: notes.length + 1, label, url });
    return notes.length;
  };
  const lead = [...cards].reverse().find((c) => c.title === "Top story") ?? cards[cards.length - 1];
  const groups = new Map<string, WatchCard[]>();
  for (const card of cards) {
    if (card === lead) continue;
    const key = card.section ?? card.title ?? "More";
    groups.set(key, [...(groups.get(key) ?? []), card]);
  }
  const rank = (key: string) =>
    key === "Coming up" ? 99 : ORDER.includes(key) ? ORDER.indexOf(key) : 50;
  const keys = [...groups.keys()].sort((a, b) => rank(a) - rank(b));
  const para = (card: WatchCard): ArticleParagraph => ({
    cardId: card.id,
    text: edit(card.body),
    notes: card.sources.map((s) => noteFor(s.label, s.url)),
    flag: card.flag,
  });
  const sections: ArticleSection[] = [];
  if (lead) sections.push({ heading: null, paragraphs: [para(lead)] });
  for (const key of keys)
    sections.push({ heading: HEADINGS[key] ?? key, paragraphs: groups.get(key)!.map(para) });
  return {
    headline: LUMBER_EDITORIAL.headline,
    deck: LUMBER_EDITORIAL.deck,
    byline: "By Lumber Watch",
    dateline: dateline(cards),
    sections,
    notes,
    cardIds: cards.map((c) => c.id),
  };
}

/** Whole sentences up to `max` characters; a single long sentence is cut at a word. */
export function cutAtSentence(text: string, max: number = TEASER_MAX_CHARS): string {
  const sentences = text.split(/(?<=[.!?])\s+(?=[A-Z0-9"“(])/);
  let out = "";
  for (const sentence of sentences) {
    const next = out ? `${out} ${sentence}` : sentence;
    if (next.length > max) break;
    out = next;
  }
  if (out) return out;
  const words = text.slice(0, max - 1).replace(/\s+\S*$/, "");
  return `${words}…`;
}

/** The only Lumber strings that may leave the server while the source is locked. */
export function lumberTeaser(article: LumberArticle): LumberTeaser {
  const paragraphs = article.sections.flatMap((s) => s.paragraphs);
  const lede =
    paragraphs.map((p) => cutAtSentence(p.text)).find((t) => !TEASER_BLOCKED.test(t)) ?? "";
  return {
    headline: article.headline,
    deck: article.deck,
    lede,
    byline: article.byline,
    dateline: article.dateline,
  };
}

/** The single card that stands in for locked Lumber in RELAY, FEED, the circle and feed.xml. */
export function lumberTeaserCard(lumberCards: readonly WatchCard[]): WatchCard | null {
  const cards = lumberCards.filter((c) => c.bot === "lumber");
  if (cards.length === 0) return null;
  const teaser = lumberTeaser(buildLumberArticle(cards));
  const newest = cards.reduce((a, b) =>
    Date.parse(b.publishedAt) > Date.parse(a.publishedAt) ? b : a,
  );
  return {
    id: "lumber-restricted",
    bot: "lumber",
    briefingId: "lumber-restricted",
    briefingTitle: "Lumber Watch",
    briefingLabel: LUMBER_LOCK_COPY.badge,
    publishedAt: newest.publishedAt,
    section: null,
    n: null,
    title: teaser.headline,
    body: teaser.lede,
    sources: [],
    sourceNote: null,
    flag: null,
    restricted: true,
  };
}

/**
 * Applies the lock flags: cards from locked sources are removed; a locked Lumber source is
 * replaced by its one teaser card, placed where its newest card was. Never mutates input.
 */
export function applyLocks(cards: readonly WatchCard[], bots: readonly WatchBot[]): WatchCard[] {
  const locked = new Set(bots.filter((b) => b.locked).map((b) => b.id));
  if (locked.size === 0) return [...cards];
  const teaser = locked.has("lumber") ? lumberTeaserCard(cards) : null;
  const out: WatchCard[] = [];
  let placed = false;
  const sorted = [...cards];
  for (const card of sorted) {
    if (!locked.has(card.bot)) {
      if (teaser && !placed && Date.parse(card.publishedAt) < Date.parse(teaser.publishedAt)) {
        out.push(teaser);
        placed = true;
      }
      out.push(card);
    }
  }
  if (teaser && !placed) out.push(teaser);
  return out;
}
