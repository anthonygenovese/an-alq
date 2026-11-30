// SPDX-License-Identifier: MIT
import assert from "node:assert/strict";
import test from "node:test";
import { WATCH_CARDS } from "../lib/watch/data.ts";
import {
  PUBLIC_STRIP_PERSONALITIES,
  cardsForView,
  ownerViewAllowed,
} from "../lib/watch/public-config.ts";
import {
  PERSONALITIES,
  stripCard,
  stripCards,
  stripText,
} from "../lib/watch/strip-personalities.ts";

const display = (card: (typeof WATCH_CARDS)[number]) =>
  [card.briefingTitle, card.briefingLabel, card.section, card.title, card.body, card.sourceNote]
    .concat(card.sources.map((s) => s.label))
    .filter(Boolean)
    .join("\n");

function nameRegex(name: string) {
  return new RegExp(`(?<![\\w-])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w-])`, "i");
}

test("flag defaults to true", () => {
  assert.equal(PUBLIC_STRIP_PERSONALITIES, true);
});

test("every listed name and handle is gone from every display string", () => {
  const stripped = stripCards(WATCH_CARDS);
  for (const card of stripped) {
    const text = display(card);
    for (const person of PERSONALITIES) {
      for (const name of person.names)
        assert.doesNotMatch(text, nameRegex(name), `${card.id}: ${name}`);
      for (const handle of person.handles) {
        assert.doesNotMatch(text, nameRegex(handle), `${card.id}: ${handle}`);
      }
    }
    assert.doesNotMatch(text, /\(aka /i, card.id);
  }
});

test("the raw data really does contain the names (so the test above means something)", () => {
  const raw = WATCH_CARDS.map(display).join("\n");
  for (const name of [
    "Nick Shirley",
    "Zack X",
    "Zak X",
    "Jake Lang",
    "Chud the Builder",
    "Dalton",
  ]) {
    assert.match(raw, nameRegex(name), name);
  }
});

test("source data is unchanged (deep-equal before and after)", () => {
  const before = structuredClone(WATCH_CARDS);
  stripCards(WATCH_CARDS);
  stripCards(stripCards(WATCH_CARDS));
  assert.deepEqual(WATCH_CARDS, before);
});

test("same cards, same sources, same hrefs", () => {
  const stripped = stripCards(WATCH_CARDS);
  assert.equal(stripped.length, WATCH_CARDS.length);
  stripped.forEach((card, i) => {
    const raw = WATCH_CARDS[i]!;
    assert.equal(card.id, raw.id);
    assert.equal(card.flag, raw.flag);
    assert.equal(card.publishedAt, raw.publishedAt);
    assert.deepEqual(
      card.sources.map((s) => s.url),
      raw.sources.map((s) => s.url),
    );
  });
});

test("idempotent", () => {
  const once = stripCards(WATCH_CARDS);
  assert.deepEqual(stripCards(once), once);
  for (const card of once) assert.deepEqual(stripCard(card), card);
});

test("possessives, @handles, profile labels, alias lists, sentence starts", () => {
  assert.equal(
    stripText("Dalton's bond and Shirley’s merch"),
    "Streamer D's bond and Commentator A’s merch",
  );
  assert.equal(stripText("ping @GDaddyzs today"), "ping Commentator B today");
  assert.equal(stripText("x.com/nickshirleyy"), "Commentator A profile");
  assert.equal(stripText("Dalton (aka Death, Death-Early, Chud the Builder)"), "Streamer D");
  assert.equal(
    stripText("Charlie Kirk spoke. Then Charlie Kirk left."),
    "A commentator spoke. Then a commentator left.",
  );
  assert.equal(stripText("Death is not a name on its own"), "Death is not a name on its own");
  assert.equal(stripText("Larry Krasner"), "Larry Krasner");
});

test("gate: owner view only on preview or local dev, never production", () => {
  assert.equal(ownerViewAllowed({ VERCEL_ENV: "production", NODE_ENV: "development" }), false);
  assert.equal(ownerViewAllowed({ VERCEL_ENV: "preview", NODE_ENV: "production" }), true);
  assert.equal(ownerViewAllowed({ NODE_ENV: "development" }), true);
  assert.equal(ownerViewAllowed({ NODE_ENV: "production" }), false, "unknown host says no");
  assert.equal(ownerViewAllowed({}), false);
});

test("cardsForView: production always strips, even when the owner view is asked for", () => {
  const prod = { VERCEL_ENV: "production" };
  const owner = cardsForView(WATCH_CARDS, { view: "owner", env: prod }, stripCards);
  assert.deepEqual(owner, stripCards(WATCH_CARDS));
  const preview = { VERCEL_ENV: "preview" };
  assert.deepEqual(cardsForView(WATCH_CARDS, { view: "owner", env: preview }, stripCards), [
    ...WATCH_CARDS,
  ]);
  assert.deepEqual(
    cardsForView(WATCH_CARDS, { view: "public", env: preview }, stripCards),
    stripCards(WATCH_CARDS),
  );
});

test("flag toggle: strip=false shows raw cards in the public view", () => {
  const prod = { VERCEL_ENV: "production" };
  assert.deepEqual(
    cardsForView(WATCH_CARDS, { view: "public", env: prod, strip: false }, stripCards),
    [...WATCH_CARDS],
  );
  assert.deepEqual(
    cardsForView(WATCH_CARDS, { view: "public", env: prod, strip: true }, stripCards),
    stripCards(WATCH_CARDS),
  );
});
