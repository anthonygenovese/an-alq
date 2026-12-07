// SPDX-License-Identifier: MIT
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { WATCH_BOTS, isLocked, type WatchBot } from "../lib/watch/bots.ts";
import { WATCH_CARDS, sortedCards } from "../lib/watch/data.ts";
import { deriveEvents } from "../lib/watch/events.ts";
import {
  LUMBER_EDITORIAL,
  LUMBER_LOCK_COPY,
  TEASER_BLOCKED,
  TEASER_MAX_CHARS,
  applyLocks,
  buildLumberArticle,
  cutAtSentence,
  lumberTeaser,
  lumberTeaserCard,
} from "../lib/watch/lumber-article.ts";
import { buildRss } from "../lib/watch/rss.ts";
import { DECAY_CONFIG, liveCircle } from "../lib/time-decay.ts";

const LUMBER = WATCH_CARDS.filter((c) => c.bot === "lumber");
const article = buildLumberArticle(WATCH_CARDS);
const teaser = lumberTeaser(article);
const teaserText = [teaser.headline, teaser.deck, teaser.lede, teaser.byline, teaser.dateline].join(
  "\n",
);
const published = applyLocks(sortedCards(WATCH_CARDS), WATCH_BOTS);
const unlockedBots: WatchBot[] = WATCH_BOTS.map((b) => ({ ...b, locked: false }));

/** Distinctive strings from the locked remainder (never in the teaser). */
const REMAINDER = [
  "Richmond Plywood",
  "50 million to $60 million",
  "Bois-Franc",
  "Saint-Michel-des-Saints",
  "Castlegar",
  "Tree Farm Licence 3",
  "NB Power",
  "chip and sawdust",
];
const EMPLOYERS = /\b(?:FEA|J\.\s?D\.\s?Irving|Irving|Schwaiger)\b/;

test("remainder strings are real hidden Lumber text (refresh them with the weekly data)", () => {
  const hidden = LUMBER.map((c) => `${c.title ?? ""} ${c.body}`).join("\n");
  for (const s of REMAINDER) assert.ok(hidden.includes(s), s);
});

test("the lock flag: Lumber is locked by default, every other source is not", () => {
  assert.equal(isLocked("lumber"), true);
  for (const bot of WATCH_BOTS.filter((b) => b.id !== "lumber"))
    assert.equal(bot.locked, false, bot.id);
});

test("the article is built from Lumber cards only, every card used once", () => {
  assert.deepEqual([...article.cardIds].sort(), LUMBER.map((c) => c.id).sort());
  const used = article.sections.flatMap((s) => s.paragraphs.map((p) => p.cardId));
  assert.deepEqual([...used].sort(), LUMBER.map((c) => c.id).sort());
  for (const p of article.sections.flatMap((s) => s.paragraphs)) {
    const card = LUMBER.find((c) => c.id === p.cardId)!;
    // Text is the card's own, apart from the documented light edits.
    const core = p.text
      .replace(/^On (\w+ \d+),/, "")
      .slice(0, 30)
      .trim();
    assert.ok(card.body.includes(core), p.cardId);
  }
  const urls = new Set(LUMBER.flatMap((c) => c.sources.map((s) => s.url)));
  assert.deepEqual(new Set(article.notes.map((n) => n.url)), urls, "notes are the real sources");
  assert.equal(article.byline, "By Lumber Watch");
  for (const id of LUMBER_EDITORIAL.from)
    assert.ok(
      LUMBER.some((c) => c.id === id),
      id,
    );
});

test("teaser: short, cut at a sentence, no employer names and no Geno", () => {
  assert.ok(teaser.lede.length > 80 && teaser.lede.length <= TEASER_MAX_CHARS);
  assert.match(teaser.lede, /[.!?]$/);
  assert.ok(article.sections[0]!.paragraphs[0]!.text.startsWith(teaser.lede));
  assert.doesNotMatch(teaserText, TEASER_BLOCKED);
  assert.doesNotMatch(teaserText, /Geno/);
  for (const s of REMAINDER) assert.ok(!teaserText.includes(s), s);
  assert.equal(cutAtSentence("One. Two two. Three three three.", 14), "One. Two two.");
  assert.equal(cutAtSentence("a ".repeat(200), 20).length <= 20, true);
});

test("published cards: Lumber is one restricted teaser card with teaser text only", () => {
  const lumber = published.filter((c) => c.bot === "lumber");
  assert.equal(lumber.length, 1);
  const card = lumber[0]!;
  assert.equal(card.restricted, true);
  assert.equal(card.title, teaser.headline);
  assert.equal(card.body, teaser.lede);
  assert.deepEqual(card.sources, []);
  const json = JSON.stringify(published);
  for (const s of REMAINDER) assert.ok(!json.includes(s), s);
  assert.doesNotMatch(JSON.stringify(card), EMPLOYERS);
  assert.deepEqual(lumberTeaserCard(LUMBER), card);
});

test("calendar, circle and feed.xml: no Lumber events, one teaser in circle and feed", () => {
  assert.equal(deriveEvents(published).filter((e) => e.bot === "lumber").length, 0);
  assert.ok(
    deriveEvents(WATCH_CARDS).some((e) => e.bot === "lumber"),
    "unlocked would have some",
  );

  const now = Date.parse("2026-11-29T22:00:00-05:00");
  const circle = liveCircle(published, now, DECAY_CONFIG.WINDOW_HOURS);
  assert.ok(circle.entries.filter((e) => e.item.bot === "lumber").length <= 1);

  const xml = buildRss(published, WATCH_BOTS);
  const items = xml.split("<item>").slice(1);
  const lumberItems = items.filter((i) => i.includes("<category>Lumber Watch</category>"));
  assert.equal(lumberItems.length, 1);
  assert.match(lumberItems[0]!, /\[RESTRICTED\]/);
  assert.match(lumberItems[0]!, /<link>https:\/\/an-alq\.com\/lumber<\/link>/);
  for (const s of REMAINDER) assert.ok(!xml.includes(s), s);
  assert.doesNotMatch(xml, EMPLOYERS);
});

test("other sources are unchanged; unlocking restores every Lumber card", () => {
  for (const id of ["defense", "materials", "starlink", "spy", "morning"] as const) {
    assert.deepEqual(
      published.filter((c) => c.bot === id),
      sortedCards(WATCH_CARDS).filter((c) => c.bot === id),
      id,
    );
  }
  const unlocked = applyLocks(sortedCards(WATCH_CARDS), unlockedBots);
  assert.deepEqual(unlocked, sortedCards(WATCH_CARDS));
  assert.equal(unlocked.filter((c) => c.bot === "lumber").length, LUMBER.length);
});

test("lock copy is fixed and neutral", () => {
  assert.equal(
    LUMBER_LOCK_COPY.disclaimer,
    "Lumber Watch is a restricted briefing. The full story is not publicly available.",
  );
  assert.equal(LUMBER_LOCK_COPY.popup, "You don't have access to this story.");
  assert.equal(LUMBER_LOCK_COPY.close, "Close");
});

const ROOT = new URL("..", import.meta.url).pathname;
function files(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}

test("build output (when built): /lumber is the locked teaser with a popup and no inputs", () => {
  const html = join(ROOT, ".next/server/app/lumber.html");
  if (!existsSync(html)) return;
  const page = readFileSync(html, "utf8");
  assert.ok(page.includes(LUMBER_LOCK_COPY.disclaimer));
  assert.ok(page.includes('role="dialog"'));
  assert.ok(page.includes("restricted-modal"));
  assert.doesNotMatch(page, /<(input|textarea|select|form)\b/i);
  assert.doesNotMatch(page, /password|sign in|unlock/i);
});

test("build output (when built): no locked Lumber text or employer names anywhere", () => {
  const out = [...files(join(ROOT, ".next/server/app")), ...files(join(ROOT, ".next/static"))];
  for (const path of out) {
    const body = readFileSync(path, "latin1");
    for (const s of REMAINDER.filter((x) => /^[\x20-\x7e]+$/.test(x)))
      assert.ok(!body.includes(s), `${path}: ${s}`);
    assert.equal(EMPLOYERS.exec(body)?.[0], undefined, path);
  }
});
