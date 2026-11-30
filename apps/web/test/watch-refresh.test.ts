// SPDX-License-Identifier: MIT
/**
 * scripts/refresh-watch-data.ts: the drops format round-trips, and every rule refuses bad input
 * (Lumber unlocked, civic drops, personalities, missing links, bad flags, locked-only fields).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { WATCH_BOTS } from "../lib/watch/bots.ts";
import { WATCH_CARDS } from "../lib/watch/data.ts";
import {
  cardsToDrops,
  checkDrops,
  dropsToCards,
  personalityPattern,
  replaceCards,
  type DropsFile,
} from "../scripts/refresh-watch-data.ts";

const guard = readFileSync(new URL("./no-personalities.test.ts", import.meta.url), "utf8");
const personalities = personalityPattern(guard);
// A blocked name, taken from the guard list so this file names nobody itself.
const blocked = guard.match(/const NAMES = \[\s*"([^"]+)"/)![1]!;
const current = (): DropsFile => JSON.parse(JSON.stringify(cardsToDrops(WATCH_CARDS)));

test("export then import gives back exactly the current cards", () => {
  assert.deepEqual(dropsToCards(cardsToDrops(WATCH_CARDS)), [...WATCH_CARDS]);
  assert.deepEqual(checkDrops(current(), { personalities }), []);
});

test("replaceCards swaps only the array and keeps header and helpers", () => {
  const src = readFileSync(new URL("../lib/watch/data.ts", import.meta.url), "utf8");
  const out = replaceCards(src, WATCH_CARDS.slice(0, 1));
  assert.ok(out.startsWith(src.slice(0, src.indexOf("export const WATCH_CARDS"))));
  assert.match(out, /export function sortedCards/);
  assert.equal(out.match(/\bid: "/g)?.length, 1);
});

test("refuses when Lumber is not locked", () => {
  const bots = WATCH_BOTS.map((b) => (b.id === "lumber" ? { ...b, locked: false } : b));
  assert.ok(
    checkDrops(current(), { personalities, bots }).some((p) => /lumber is not locked/.test(p)),
  );
});

test("refuses civic drops and locked-only or sample fields", () => {
  const f = current();
  f.drops.push({ ...f.drops[0]!, bot: "civic", briefingId: "civic-x" });
  (f.drops[1]!.items[0] as Record<string, unknown>).sample = true;
  (f.drops[2]!.items[0] as Record<string, unknown>).restricted = true;
  const problems = checkDrops(f, { personalities });
  assert.ok(problems.some((p) => /civic drops are not accepted/.test(p)));
  assert.ok(problems.some((p) => /"sample" is not allowed/.test(p)));
  assert.ok(problems.some((p) => /"restricted" is not allowed/.test(p)));
});

test("refuses personality names, unlinked items, bad flags and bad timestamps", () => {
  const f = current();
  f.drops[0]!.items[0]!.body = `A post from ${blocked} was quoted here at length today.`;
  f.drops[0]!.items[1] = { ...f.drops[0]!.items[1]!, sources: [] };
  f.drops[1]!.items[0]!.flag = "rumour" as never;
  f.drops[2]!.publishedAt = "2026-11-30T12:00:00Z";
  const problems = checkDrops(f, { personalities });
  assert.ok(problems.some((p) => /blocked personality/.test(p)));
  assert.ok(problems.some((p) => /at least one linked source/.test(p)));
  assert.ok(problems.some((p) => /bad flag/.test(p)));
  assert.ok(problems.some((p) => /ET offset/.test(p)));
});
