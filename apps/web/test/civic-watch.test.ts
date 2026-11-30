// SPDX-License-Identifier: MIT
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { OPT_IN_NOTE, WATCH_BOTS, watchBot } from "../lib/watch/bots.ts";
import { CIVIC_X_SOURCES, civicSampleCards, etIso } from "../lib/watch/civic.ts";
import { WATCH_CARDS, sortedCards } from "../lib/watch/data.ts";
import { deriveEvents, todayET } from "../lib/watch/events.ts";
import { DECAY_CONFIG, liveCircle } from "../lib/time-decay.ts";
import { buildRss } from "../lib/watch/rss.ts";

const NOW = new Date("2026-11-30T03:00:00Z"); // Nov 29, 10:00 PM ET
const cards = civicSampleCards(NOW);

test("Civic Watch is registered with its own chip and monogram", () => {
  const civic = watchBot("civic");
  assert.equal(civic.id, "civic");
  assert.equal(civic.name, "Civic Watch");
  assert.equal(civic.chip, "Civic");
  assert.equal(civic.monogram, "CW");
  assert.equal(new Set(WATCH_BOTS.map((b) => b.monogram)).size, WATCH_BOTS.length);
  const css = readFileSync(new URL("../components/watch.css", import.meta.url), "utf8");
  assert.match(css, /--bot-civic:/);
  assert.match(css, /\.watch \.bot-civic \{/);
});

test("the civic X-source list is empty, and no briefing card is civic", () => {
  assert.deepEqual(CIVIC_X_SOURCES, []);
  assert.equal(WATCH_CARDS.filter((c) => c.bot === "civic").length, 0);
});

test("every civic card is a marked sample with a fictional office and no real source", () => {
  assert.equal(cards.length, 4);
  for (const c of cards) {
    assert.equal(c.bot, "civic");
    assert.equal(c.sample, true, c.id);
    assert.equal(c.briefingLabel, "Public offices");
    assert.ok(c.civic, c.id);
    assert.match(c.civic.holder, /\(sample\)$/, c.id);
    assert.match(c.civic.jurisdiction, /\(fictional\)$/, c.id);
    assert.match(`${c.title} ${c.body}`, /sample/i, c.id);
    assert.match(c.body, /Placeholder text/, c.id);
    assert.deepEqual(c.sources, [], c.id);
    assert.match(c.sourceNote ?? "", /Placeholder card/);
    assert.equal(c.flag, null);
  }
});

test("opt-in and opt-out examples, with the right notes", () => {
  const optIn = cards.filter((c) => c.civic?.optIn === "in");
  const optOut = cards.filter((c) => c.civic?.optIn === "out");
  assert.equal(optIn.length, 2);
  assert.equal(optOut.length, 2);
  assert.match(
    OPT_IN_NOTE.in,
    /opted in to coverage of its public statements and official schedule/,
  );
  assert.match(OPT_IN_NOTE.out, /opted out of featured coverage/);
  // Opt-out cards show only the public record: no statements or schedule.
  for (const c of optOut) {
    assert.match(c.body, /public record/i);
    assert.doesNotMatch(c.body, /statement|schedule/i);
  }
  assert.ok(optIn.some((c) => /Sample statement/.test(c.body)));
  assert.ok(optIn.every((c) => /Sample schedule/.test(c.body)));
});

test("dated from build time: inside the 24h window now, events in the next 7 days", () => {
  for (const c of cards) {
    const age = NOW.getTime() - Date.parse(c.publishedAt);
    assert.ok(age > 0 && age < 12 * 3_600_000, c.id);
    assert.match(c.publishedAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00-0[45]:00$/);
  }
  const circle = liveCircle(cards, NOW.getTime(), DECAY_CONFIG.WINDOW_HOURS);
  assert.equal(circle.entries.length, 4);
  // A day later they have aged off unless the site is rebuilt.
  const later = liveCircle(cards, NOW.getTime() + 30 * 3_600_000, DECAY_CONFIG.WINDOW_HOURS);
  assert.equal(later.entries.length, 0);

  const events = deriveEvents(cards);
  assert.deepEqual(
    events.map((e) => e.date),
    ["2026-12-02", "2026-12-04"],
  );
  const today = todayET(NOW.getTime());
  for (const e of events) {
    assert.equal(e.sample, true);
    assert.equal(e.bot, "civic");
    assert.equal(e.sourceUrl, null);
    assert.ok(e.date > today && e.date <= "2026-12-06", e.date);
    assert.match(e.label, /Sample schedule/);
  }
});

test("etIso keeps the ET offset across DST", () => {
  assert.equal(etIso(new Date("2026-11-30T03:00:00Z")), "2026-11-29T22:00:00-05:00");
  assert.equal(etIso(new Date("2026-07-01T16:30:00Z")), "2026-07-01T12:30:00-04:00");
});

test("feed.xml: civic items are marked SAMPLE with office and coverage lines", () => {
  const xml = buildRss(sortedCards([...WATCH_CARDS, ...cards]), WATCH_BOTS);
  assert.equal(xml.match(/<item>/g)?.length, WATCH_CARDS.length + 4);
  assert.equal(xml.match(/Civic Watch · \[SAMPLE\]/g)?.length, 4);
  assert.match(xml, /Opted in: public statements and official schedule\./);
  assert.match(xml, /Opted out of featured coverage: public record only\./);
  assert.match(xml, /<link>https:\/\/an-alq\.com\/feed#civic-sample-rivera<\/link>/);
});

test("rendered FEED (when built) shows opt-in and opt-out civic cards as samples", () => {
  const html = new URL("../.next/server/app/feed.html", import.meta.url);
  if (!existsSync(html)) return;
  const page = readFileSync(html, "utf8");
  assert.equal(page.match(/class="watch-card bot-civic/g)?.length, 4);
  assert.equal(page.match(/data-opt-in="in"/g)?.length, 2);
  assert.equal(page.match(/data-opt-in="out"/g)?.length, 2);
  assert.equal(page.match(/is-opted-out/g)?.length, 2);
  assert.ok(page.includes("This office has opted out of featured coverage."));
  assert.ok(page.includes("opted in to coverage of its public statements and official schedule"));
  assert.equal(page.match(/Sample · placeholder/g)?.length, 4);
});
