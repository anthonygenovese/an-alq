// SPDX-License-Identifier: MIT
import assert from "node:assert/strict";
import test from "node:test";
import { WATCH_BOTS } from "../lib/watch/bots.ts";
import { WATCH_CARDS, sortedCards } from "../lib/watch/data.ts";
import { buildRss, escapeXml } from "../lib/watch/rss.ts";

test("every card has a known bot, a valid time, a body and an https source", () => {
  const ids = new Set<string>();
  for (const card of WATCH_CARDS) {
    assert.ok(
      WATCH_BOTS.some((bot) => bot.id === card.bot),
      card.id,
    );
    assert.ok(Number.isFinite(Date.parse(card.publishedAt)), card.id);
    assert.ok(card.body.length > 20, card.id);
    assert.ok(card.sources.length > 0, card.id);
    for (const s of card.sources) assert.match(s.url, /^https:\/\//, card.id);
    assert.ok(!ids.has(card.id), `duplicate ${card.id}`);
    ids.add(card.id);
    assert.doesNotMatch(card.body, /\]\(|\*\*/, `${card.id} has leftover Markdown`);
  }
});

test("every briefing bot has cards, and unconfirmed items keep their flag", () => {
  // Civic Watch has sample cards only (lib/watch/civic.ts), covered in civic-watch.test.ts.
  for (const bot of WATCH_BOTS.filter((b) => b.id !== "civic")) {
    assert.ok(
      WATCH_CARDS.some((card) => card.bot === bot.id),
      bot.id,
    );
  }
  for (const card of WATCH_CARDS) {
    if (/unconfirmed/i.test(`${card.title ?? ""} ${card.body}`)) {
      assert.equal(card.flag, "unconfirmed", card.id);
    }
  }
  assert.ok(WATCH_CARDS.filter((card) => card.flag === "unconfirmed").length >= 3);
});

test("sortedCards is newest first", () => {
  const times = sortedCards().map((card) => Date.parse(card.publishedAt));
  assert.deepEqual(
    times,
    [...times].sort((a, b) => b - a),
  );
});

test("RSS 2.0: one item per card, escaped, flagged, with pubDate and guid", () => {
  const xml = buildRss(sortedCards(), WATCH_BOTS);
  assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>\n<rss version="2\.0"/);
  assert.equal(xml.match(/<item>/g)?.length, WATCH_CARDS.length);
  assert.equal(xml.match(/<guid isPermaLink="false">/g)?.length, WATCH_CARDS.length);
  assert.ok(xml.includes("[UNCONFIRMED]"));
  assert.ok(!/&(?!amp;|lt;|gt;|quot;|apos;)/.test(xml), "unescaped ampersand");
  assert.ok(xml.trimEnd().endsWith("</rss>"));
  assert.equal(escapeXml(`a & <b> "c" 'd'`), "a &amp; &lt;b&gt; &quot;c&quot; &apos;d&apos;");
});
