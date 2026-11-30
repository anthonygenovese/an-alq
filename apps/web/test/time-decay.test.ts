// SPDX-License-Identifier: MIT
import assert from "node:assert/strict";
import test from "node:test";
import {
  DECAY_CONFIG,
  accelFactor,
  ageLabel,
  decayAt,
  liveCircle,
  windowMs,
} from "../lib/time-decay.ts";

const HOUR = 60 * 60 * 1000;
const NOW = Date.parse("2026-11-29T20:00:00-05:00");
const W = windowMs(24);

test("config holds the agreed defaults in one place", () => {
  assert.equal(DECAY_CONFIG.WINDOW_HOURS, 24);
  assert.deepEqual([...DECAY_CONFIG.WINDOW_HOURS_OPTIONS], [24, 12]);
  assert.equal(DECAY_CONFIG.PER_BOT_MAX_VISIBLE, 20);
  assert.equal(DECAY_CONFIG.CIRCLE_MAX_VISIBLE, 60);
  assert.equal(DECAY_CONFIG.ACCEL_EXPONENT, 1);
  assert.equal(DECAY_CONFIG.TICK_MS, 60_000);
});

test("curve: holds at full strength, eases down, reaches the floor at the edge", () => {
  assert.deepEqual(decayAt(NOW, NOW, W), { ageMs: 0, remaining: 1, opacity: 1, visible: true });
  assert.equal(decayAt(NOW - 6 * HOUR, NOW, W).opacity, 1, "end of hold (25%)");
  const mid = decayAt(NOW - 15 * HOUR, NOW, W);
  const floor = DECAY_CONFIG.FLOOR_OPACITY;
  assert.ok(Math.abs(mid.opacity - (floor + (1 - floor) / 2)) < 1e-9, "midpoint of the fade");
  assert.ok(Math.abs(mid.remaining - 9 / 24) < 1e-9);
  const edge = decayAt(NOW - W, NOW, W);
  assert.ok(edge.visible);
  assert.ok(Math.abs(edge.opacity - floor) < 1e-9);
});

test("curve is monotonic: older never brighter", () => {
  let last = 1;
  for (let h = 0; h <= 24; h += 0.25) {
    const { opacity } = decayAt(NOW - h * HOUR, NOW, W);
    assert.ok(opacity <= last + 1e-12, `${h}h`);
    last = opacity;
  }
});

test("drop-off: one ms past the window is gone", () => {
  const gone = decayAt(NOW - W - 1, NOW, W);
  assert.equal(gone.visible, false);
  assert.equal(gone.opacity, 0);
});

test("future timestamps count as brand new; bad dates drop", () => {
  assert.equal(decayAt(NOW + HOUR, NOW, W).remaining, 1);
  assert.equal(decayAt(Number.NaN, NOW, W).visible, false);
});

test("12h option drops what 24h keeps", () => {
  const items = [
    { id: "a", bot: "spy", publishedAt: new Date(NOW - 2 * HOUR).toISOString() },
    { id: "b", bot: "spy", publishedAt: new Date(NOW - 18 * HOUR).toISOString() },
  ];
  assert.deepEqual(
    liveCircle(items, NOW).entries.map((e) => e.item.id),
    ["a", "b"],
  );
  assert.deepEqual(
    liveCircle(items, NOW, { windowHours: 12 }).entries.map((e) => e.item.id),
    ["a"],
  );
});

test("accel formula: 1 at or under the ceiling, N / ceiling above it", () => {
  assert.equal(accelFactor(0), 1);
  assert.equal(accelFactor(60), 1);
  assert.equal(accelFactor(120), 2);
  assert.equal(accelFactor(120, 60, 2), 4);
});

test("both visible sets shrink together as the clock moves", () => {
  const items = [0, 4, 8, 12, 16, 20].flatMap((h) => [
    { id: `spy-${h}`, bot: "spy", publishedAt: new Date(NOW - h * HOUR).toISOString() },
    { id: `def-${h}`, bot: "defense", publishedAt: new Date(NOW - h * HOUR).toISOString() },
  ]);
  const count = (now: number, bot: string) =>
    liveCircle(items, now).entries.filter((e) => e.item.bot === bot).length;
  assert.equal(count(NOW, "spy"), 6);
  assert.equal(count(NOW + 6 * HOUR, "spy"), 5);
  assert.equal(count(NOW + 6 * HOUR, "defense"), 5);
  assert.equal(count(NOW + 14 * HOUR, "spy"), 3);
  assert.equal(count(NOW + 25 * HOUR, "spy"), 0);
});

/** Synthetic stress fixture: 200 cards a day across five bots. Test data only, never shown. */
function syntheticDay(perDay: number, days = 2) {
  const bots = ["spy", "defense", "materials", "lumber", "starlink"];
  const weights = [0.3, 0.3, 0.15, 0.15, 0.1];
  const items: { id: string; bot: string; publishedAt: string }[] = [];
  const step = (24 * HOUR) / perDay;
  let seed = 42;
  for (let i = 0; i < perDay * days; i += 1) {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    const r = seed / 2147483648;
    let acc = 0;
    let bot = bots[0]!;
    for (let b = 0; b < bots.length; b += 1) {
      acc += weights[b]!;
      if (r < acc) {
        bot = bots[b]!;
        break;
      }
    }
    items.push({ id: `syn-${i}`, bot, publishedAt: new Date(NOW - i * step).toISOString() });
  }
  return items;
}

test("stress: 200 cards/day stays within the caps and speeds up decay", () => {
  const items = syntheticDay(200);
  const result = liveCircle(items, NOW);
  assert.ok(result.inWindow >= 199 && result.inWindow <= 201, `inWindow ${result.inWindow}`);
  assert.ok(result.afterBotCap <= 5 * DECAY_CONFIG.PER_BOT_MAX_VISIBLE);
  assert.ok(result.entries.length <= DECAY_CONFIG.CIRCLE_MAX_VISIBLE);
  assert.ok(result.accel > 1, "over the ceiling means faster decay");
  assert.equal(result.effectiveWindowMs, result.baseWindowMs / result.accel);
  const perBot = new Map<string, number>();
  for (const { item, decay } of result.entries) {
    perBot.set(item.bot, (perBot.get(item.bot) ?? 0) + 1);
    assert.ok(decay.ageMs <= result.effectiveWindowMs);
  }
  for (const n of perBot.values()) assert.ok(n <= DECAY_CONFIG.PER_BOT_MAX_VISIBLE);
  // Newest first, deterministic for a fixed now.
  const ages = result.entries.map((e) => e.decay.ageMs);
  assert.deepEqual(
    ages,
    [...ages].sort((a, b) => a - b),
  );
  assert.deepEqual(
    liveCircle(items, NOW).entries.map((e) => e.item.id),
    result.entries.map((e) => e.item.id),
  );
});

test("stress: a quiet day under the ceiling decays at normal speed", () => {
  const result = liveCircle(syntheticDay(30, 1), NOW);
  assert.equal(result.accel, 1);
  assert.equal(result.effectiveWindowMs, W);
  assert.equal(result.entries.length, 30);
});

test("hard cap holds even when the per-bot cap allows more", () => {
  const items = syntheticDay(400, 1);
  const result = liveCircle(items, NOW, { perBotMax: 1000 });
  assert.ok(result.entries.length <= DECAY_CONFIG.CIRCLE_MAX_VISIBLE);
});

test("age labels", () => {
  assert.equal(ageLabel(0), "now");
  assert.equal(ageLabel(12 * 60000), "12m");
  assert.equal(ageLabel(5 * HOUR), "5h");
  assert.equal(ageLabel(52 * HOUR), "2d 4h");
});
