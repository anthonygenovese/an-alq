// SPDX-License-Identifier: MIT
/**
 * Spy/an-alq dedupe (lib/watch/dedupe.ts): a spy card and an anq card collapse in the All views
 * only when they share the ET date, the drop and the normalized primary source URL.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { WATCH_BOTS, cardBotLabel, isLocked, watchBot, type WatchCard } from "../lib/watch/bots.ts";
import { WATCH_CARDS, sortedCards } from "../lib/watch/data.ts";
import {
  dedupeCards,
  dedupeWithPairs,
  dropSlot,
  normalizeUrl,
  slotKey,
  viewCards,
} from "../lib/watch/dedupe.ts";
import { deriveEvents } from "../lib/watch/events.ts";
import { buildRss } from "../lib/watch/rss.ts";
import { liveCircle } from "../lib/time-decay.ts";

function card(over: Partial<WatchCard> & Pick<WatchCard, "id" | "bot">): WatchCard {
  return {
    briefingId: `${over.bot}-2026-12-01-morning`,
    briefingTitle: "Test drop",
    briefingLabel: "Morning Global",
    publishedAt: "2026-12-01T07:00:00-05:00",
    section: null,
    n: 1,
    title: "Item.",
    body: "A test item long enough to look like a card body.",
    sources: [{ label: "Example", url: "https://www.example.com/story/" }],
    sourceNote: null,
    flag: null,
    ...over,
  };
}

const spy = card({ id: "spy-1", bot: "spy", body: "Spy text, published first." });
const anq = card({
  id: "anq-1",
  bot: "anq",
  publishedAt: "2026-12-01T07:04:00-05:00",
  body: "an-alq text, published four minutes later.",
  sources: [
    { label: "Example (tracked)", url: "https://Example.com/story?utm_source=x&utm_medium=y#top" },
    { label: "Second outlet", url: "https://second.example.org/b" },
  ],
  flag: "unconfirmed",
});

test("the an-alq chip is its own source, separate from Little Spy Bot", () => {
  const bot = watchBot("anq");
  assert.equal(bot.id, "anq");
  assert.equal(bot.chip, "an-alq");
  assert.equal(bot.name, "an-alq");
  assert.equal(bot.locked, false);
  assert.notEqual(watchBot("spy").name, bot.name);
  assert.ok(!isLocked("anq"));
});

test("URL normalization: host case, www, tracking params, hash and trailing slash", () => {
  const want = "https://example.com/story";
  for (const raw of [
    "https://www.example.com/story/",
    "https://EXAMPLE.com/story",
    "https://example.com/story?utm_source=feed&utm_campaign=z",
    "https://example.com/story#section-2",
    "https://www.Example.com/story/?fbclid=abc&gclid=1#x",
  ])
    assert.equal(normalizeUrl(raw), want, raw);
  assert.equal(
    normalizeUrl("https://example.com/a?id=7&utm_source=x"),
    "https://example.com/a?id=7",
  );
  assert.notEqual(
    normalizeUrl("https://example.com/a?id=7"),
    normalizeUrl("https://example.com/a?id=8"),
  );
  assert.equal(normalizeUrl("https://example.com/Story"), "https://example.com/Story"); // path case kept
});

test("slots: ET date plus the drop from the label, with the ET hour as fallback", () => {
  assert.equal(slotKey(spy), "2026-12-01/morning");
  assert.equal(
    dropSlot({ ...spy, briefingLabel: "Midday Industry & Policy", briefingId: "x" }),
    "midday",
  );
  assert.equal(
    dropSlot({ ...spy, briefingLabel: "Afternoon Tech & Local", briefingId: "x" }),
    "afternoon",
  );
  assert.equal(
    dropSlot({ briefingLabel: "Drop", briefingId: "x", publishedAt: "2026-12-01T12:05:00-05:00" }),
    "midday",
  );
  // 11:30 PM ET on Dec 1 is Dec 2 in UTC; the slot stays on the ET date.
  assert.equal(
    slotKey({
      ...spy,
      publishedAt: "2026-12-02T04:30:00Z",
      briefingLabel: "Afternoon Tech & Local",
    }),
    "2026-12-01/afternoon",
  );
});

test("same slot + same normalized URL collapses into one card with both labels", () => {
  const { cards, pairs } = dedupeWithPairs([anq, spy]);
  assert.deepEqual(pairs, [["anq-1", "spy-1"]]);
  assert.equal(cards.length, 1);
  const merged = cards[0]!;
  assert.equal(merged.id, "spy-1", "the earlier card's id");
  assert.equal(merged.body, spy.body, "the earlier card's text");
  assert.equal(merged.bot, "spy", "counts against the earlier card's bot");
  assert.deepEqual(merged.alsoBy, { bots: ["spy", "anq"], ids: ["spy-1", "anq-1"] });
  assert.equal(cardBotLabel(merged), "Little Spy Bot + an-alq");
  // Union of sources, deduped by normalized URL, earlier card's first.
  assert.deepEqual(
    merged.sources.map((s) => s.label),
    ["Example", "Second outlet"],
  );
});

test("the unconfirmed flag survives if either card has it", () => {
  assert.equal(dedupeCards([spy, anq])[0]!.flag, "unconfirmed");
  assert.equal(
    dedupeCards([
      { ...spy, flag: "unconfirmed" },
      { ...anq, flag: null },
    ])[0]!.flag,
    "unconfirmed",
  );
  assert.equal(
    dedupeCards([
      { ...spy, flag: "unverified-claim" },
      { ...anq, flag: null },
    ])[0]!.flag,
    "unverified-claim",
  );
  assert.equal(
    dedupeCards([
      { ...spy, flag: null },
      { ...anq, flag: null },
    ])[0]!.flag,
    null,
  );
});

test("a different slot does not collapse", () => {
  const midday = {
    ...anq,
    briefingLabel: "Midday Industry & Policy",
    briefingId: "anq-2026-12-01-midday",
    publishedAt: "2026-12-01T12:01:00-05:00",
  };
  assert.equal(dedupeCards([spy, midday]).length, 2);
  const nextDay = { ...anq, publishedAt: "2026-12-02T07:01:00-05:00" };
  assert.equal(dedupeCards([spy, nextDay]).length, 2);
});

test("a different primary URL does not collapse (a shared second source is not enough)", () => {
  const other = {
    ...anq,
    sources: [{ label: "Other", url: "https://other.example.net/x" }, ...spy.sources],
  };
  assert.equal(dedupeCards([spy, other]).length, 2);
});

test("only Spy/an-alq pairs collapse: same bot or other bots stay separate", () => {
  assert.equal(dedupeCards([spy, { ...spy, id: "spy-2" }]).length, 2);
  assert.equal(dedupeCards([spy, { ...anq, bot: "defense" }]).length, 2);
});

test("filtered views show each bot's own originals; All shows the collapsed card", () => {
  const list = [anq, spy, card({ id: "d-1", bot: "defense" })];
  // The merged card (id spy-1) sits where the earlier original was in the list.
  assert.deepEqual(
    viewCards(list, "all").map((c) => c.id),
    ["spy-1", "d-1"],
  );
  assert.deepEqual(viewCards(list, "spy"), [spy]);
  assert.deepEqual(viewCards(list, "anq"), [anq]);
  assert.equal(viewCards(list, "anq")[0]!.body, anq.body);
});

test("a collapsed card counts once on the circle, against the earlier card's bot", () => {
  const now = Date.parse("2026-12-01T08:00:00-05:00");
  const circle = liveCircle(dedupeCards([anq, spy]), now);
  assert.equal(circle.entries.length, 1);
  assert.equal(circle.entries[0]!.item.bot, "spy");
});

test("feed.xml: one item for the pair, titled with both bots", () => {
  const xml = buildRss(dedupeCards([anq, spy]), WATCH_BOTS);
  assert.equal(xml.match(/<item>/g)?.length, 1);
  assert.match(xml, /<title>Little Spy Bot \+ an-alq · \[UNCONFIRMED\]/);
  assert.match(xml, /<category>Little Spy Bot<\/category>\n\s*<category>an-alq<\/category>/);
});

test("real data: the an-alq Thu Nov 26 morning drop, copied with its flags and links", () => {
  const anqCards = WATCH_CARDS.filter((c) => c.bot === "anq");
  assert.equal(anqCards.length, 4);
  for (const c of anqCards) {
    assert.equal(c.briefingId, "anq-2026-11-26-morning");
    assert.equal(c.publishedAt, "2026-11-26T06:57:00-05:00");
    assert.ok(!c.sample, c.id);
    assert.ok(c.sources.length >= 2 && c.sources.every((s) => s.url.startsWith("https://")), c.id);
  }
  assert.equal(anqCards[0]!.flag, "unconfirmed");
  // Little Spy Bot's first drop was midday Nov 26, so nothing shares this slot: 0 pairs today.
  assert.equal(dedupeWithPairs(sortedCards()).pairs.length, 0);
  assert.equal(dedupeCards(sortedCards()).length, WATCH_CARDS.length);
  assert.equal(deriveEvents(dedupeCards(sortedCards())).length, deriveEvents(sortedCards()).length);
});
