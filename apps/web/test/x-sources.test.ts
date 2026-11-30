// SPDX-License-Identifier: MIT
import assert from "node:assert/strict";
import test from "node:test";
import { WATCH_BOTS, type WatchCard } from "../lib/watch/bots.ts";
import { WATCH_CARDS, sortedCards } from "../lib/watch/data.ts";
import { buildRss } from "../lib/watch/rss.ts";
import {
  DARK_AFTER_DAYS,
  X_ACCOUNT_DISCLAIMER,
  X_SOURCES,
  cardsForActiveSources,
  disclaimerFor,
  lookupFromXUser,
  needsDisclaimer,
  sourcesForCard,
  statusFromLookup,
  type XSource,
} from "../lib/watch/x-sources.ts";

const AFFECTED = [
  "morning-2026-11-28-5",
  "morning-2026-11-28-6",
  "morning-2026-11-28-7",
  "morning-2026-11-29-3",
  "morning-2026-11-29-4",
  "morning-2026-11-29-5",
];

const card = (over: Partial<WatchCard>): WatchCard => ({
  id: "t",
  bot: "morning",
  briefingId: "b",
  briefingTitle: "Morning Breakdown",
  briefingLabel: "Morning Breakdown",
  publishedAt: "2026-11-29T05:01:00-05:00",
  section: null,
  n: null,
  title: null,
  body: "Nothing new.",
  sources: [{ label: "example.com", url: "https://example.com/" }],
  sourceNote: null,
  flag: null,
  ...over,
});

test("config: the listed handles, display names and groups, primary handles only", () => {
  const handles = X_SOURCES.map((s) => s.handle);
  assert.deepEqual(handles, ["GDaddyzs", "chudthebuilder", "nickshirleyy", "JakeLang", "_FroJax"]);
  assert.ok(!handles.some((h) => h.toLowerCase() === "frojax_"), "@frojax_ is not a source");
  for (const s of X_SOURCES) {
    assert.ok(s.displayName && s.group, s.id);
    assert.match(s.handle, /^[A-Za-z0-9_]{1,15}$/, s.id);
    assert.ok(["active", "dark", "suspended", "removed"].includes(s.status), s.id);
    if (s.lastSeen) assert.match(s.lastSeen, /^\d{4}-\d{2}-\d{2}$/);
  }
  const frojax = X_SOURCES.find((s) => s.id === "frojax");
  assert.equal(frojax?.displayName, "FroJax");
  assert.equal(frojax?.status, "active");
});

test("disclaimer comes from config: exactly the cards about listed accounts", () => {
  const hit = WATCH_CARDS.filter((c) => needsDisclaimer(c)).map((c) => c.id);
  assert.deepEqual(hit.sort(), [...AFFECTED].sort());
  for (const c of WATCH_CARDS) {
    assert.equal(disclaimerFor(c), AFFECTED.includes(c.id) ? X_ACCOUNT_DISCLAIMER : null, c.id);
  }
  assert.equal(
    X_ACCOUNT_DISCLAIMER,
    "Reporting on public X posts. Not affiliated with or endorsed by these accounts.",
  );
});

test("disclaimer: a link to a listed handle or an @mention is enough; lookalikes are not", () => {
  assert.ok(
    needsDisclaimer(card({ sources: [{ label: "post", url: "https://x.com/_FroJax/status/1" }] })),
  );
  assert.ok(needsDisclaimer(card({ body: "FroJax posted a new video." })));
  assert.ok(needsDisclaimer(card({ body: "A reply from @nickshirleyy." })));
  assert.ok(!needsDisclaimer(card({ body: "Daltonville and Langley news." })));
  assert.ok(!needsDisclaimer(card({ sources: [{ label: "x", url: "https://x.com/frojax_" }] })));
  // Not a configured source: no disclaimer even if a list without it is passed.
  assert.ok(
    !needsDisclaimer(
      card({ body: "FroJax" }),
      X_SOURCES.filter((s) => s.id !== "frojax"),
    ),
  );
});

test("names stay exactly as reported: the card text is not changed", () => {
  const before = structuredClone(WATCH_CARDS);
  cardsForActiveSources(WATCH_CARDS);
  for (const c of WATCH_CARDS) disclaimerFor(c);
  assert.deepEqual(WATCH_CARDS, before);
  const zack = WATCH_CARDS.find((c) => c.id === "morning-2026-11-28-5");
  assert.match(zack?.body ?? "", /Zak X posted that, in his view, Nick Shirley/);
  assert.ok(
    WATCH_CARDS.some((c) => c.body.startsWith("Morning, Geno.")),
    "Starlink greeting kept",
  );
  assert.ok(
    WATCH_CARDS.some((c) => /J\.D\. Irving/.test(c.body)),
    "Lumber employer names kept",
  );
});

test("feed.xml: disclaimer on affected items only", () => {
  const xml = buildRss(sortedCards(WATCH_CARDS), WATCH_BOTS, "https://an-alq.com", (c) =>
    disclaimerFor(c),
  );
  const items = xml.split("<item>").slice(1);
  assert.equal(items.length, WATCH_CARDS.length);
  for (const item of items) {
    const id = /an-alq-watch-([^<]+)<\/guid>/.exec(item)?.[1] ?? "";
    assert.equal(item.includes(X_ACCOUNT_DISCLAIMER), AFFECTED.includes(id), id);
  }
  assert.ok(!buildRss(WATCH_CARDS, WATCH_BOTS).includes(X_ACCOUNT_DISCLAIMER), "off by default");
});

test("inactive accounts produce no cards; cards about other accounts stay", () => {
  const all = cardsForActiveSources(WATCH_CARDS);
  assert.equal(all.length, WATCH_CARDS.length, "everyone active today");

  const set = (id: string, status: XSource["status"]) =>
    X_SOURCES.map((s) => (s.id === id ? { ...s, status } : s));

  const noChud = cardsForActiveSources(WATCH_CARDS, set("chud-the-builder", "suspended"));
  assert.ok(
    !noChud.some((c) => c.id === "morning-2026-11-28-6" || c.id === "morning-2026-11-28-7"),
  );
  assert.equal(noChud.length, WATCH_CARDS.length - 2);

  // The Sat Zack card also names Nick Shirley: it stays while either account is active.
  const noNick = cardsForActiveSources(WATCH_CARDS, set("nick-shirley", "dark"));
  assert.ok(!noNick.some((c) => c.id === "morning-2026-11-29-3"));
  assert.ok(noNick.some((c) => c.id === "morning-2026-11-28-5"));

  const fro = card({ id: "fro", body: "FroJax posted." });
  assert.equal(cardsForActiveSources([fro]).length, 1);
  assert.equal(cardsForActiveSources([fro], set("frojax", "removed")).length, 0);
  assert.equal(cardsForActiveSources([card({})], set("frojax", "removed")).length, 1);
});

test("status mapping from an X lookup", () => {
  const now = new Date("2026-11-30T02:45:00Z");
  assert.equal(DARK_AFTER_DAYS, 30);
  assert.deepEqual(statusFromLookup({ kind: "not-found" }, now), { status: "removed" });
  assert.deepEqual(statusFromLookup({ kind: "suspended" }, now), { status: "suspended" });
  assert.deepEqual(
    statusFromLookup({ kind: "found", protected: false, lastPostAt: "2026-11-30T01:16:11Z" }, now),
    { status: "active", lastSeen: "2026-11-29" },
  );
  assert.equal(
    statusFromLookup({ kind: "found", protected: true, lastPostAt: "2026-11-29T15:00:00Z" }, now)
      .status,
    "dark",
  );
  assert.equal(
    statusFromLookup({ kind: "found", protected: false, lastPostAt: null }, now).status,
    "dark",
  );
  assert.equal(
    statusFromLookup({ kind: "found", protected: false, lastPostAt: "2026-10-20T00:00:00Z" }, now)
      .status,
    "dark",
    "41 days quiet",
  );
  assert.equal(
    statusFromLookup({ kind: "found", protected: false, lastPostAt: "2026-11-05T00:00:00Z" }, now)
      .status,
    "active",
  );
});

test("lookupFromXUser reads the X users-by-username shape", () => {
  const response = {
    data: [{ username: "_FroJax", protected: false, most_recent_post_id: "9" }],
    includes: { posts: [{ id: "9", created_at: "2026-11-29T18:55:19.000Z" }] },
    errors: [
      { value: "frojax_", title: "Forbidden", detail: "User has been suspended: [frojax_]." },
    ],
  };
  assert.deepEqual(lookupFromXUser(response, "_frojax"), {
    kind: "found",
    protected: false,
    lastPostAt: "2026-11-29T18:55:19.000Z",
  });
  assert.deepEqual(lookupFromXUser(response, "frojax_"), { kind: "suspended" });
  assert.deepEqual(
    lookupFromXUser({ errors: [{ value: "gone", title: "Not Found Error" }] }, "gone"),
    {
      kind: "not-found",
    },
  );
  const now = new Date("2026-11-30T02:45:00Z");
  assert.equal(statusFromLookup(lookupFromXUser(response, "frojax_"), now).status, "suspended");
});

test("every configured source maps cleanly through the matcher", () => {
  for (const s of X_SOURCES) {
    const viaHandle = card({ sources: [{ label: "x", url: `https://x.com/${s.handle}` }] });
    assert.deepEqual(
      sourcesForCard(viaHandle).map((m) => m.id),
      [s.id],
    );
  }
});
