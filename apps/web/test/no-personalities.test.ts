// SPDX-License-Identifier: MIT
/**
 * The site watches no X personality accounts. These handles and names must not appear in the
 * card data, in the web source, or (when a build exists in .next) in any build output.
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { WATCH_BOTS } from "../lib/watch/bots.ts";
import { WATCH_CARDS } from "../lib/watch/data.ts";
import { deriveEvents } from "../lib/watch/events.ts";
import { buildRss } from "../lib/watch/rss.ts";

const HANDLES = ["GDaddyzs", "ChudTheBuilder", "nickshirleyy", "JakeLang", "_FroJax"];
const NAMES = [
  "Zack X",
  "Zak X",
  "Zach X",
  "Chud the Builder",
  "Dalton Eatherly",
  "Eatherly",
  "Nick Shirley",
  "Jake Lang",
  "FroJax",
  "Death-Early",
];
const escape = (v: string) => v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const PATTERN = new RegExp(
  `(?<![A-Za-z0-9])(?:${[...HANDLES, ...NAMES].map(escape).join("|")})(?![A-Za-z0-9])`,
  "i",
);

const ROOT = new URL("..", import.meta.url).pathname;
const SELF = "test/no-personalities.test.ts";

function files(dir: string, keep: (path: string) => boolean): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "node_modules" ? [] : files(path, keep);
    return keep(path) ? [path] : [];
  });
}

test("no personality handle or name in the card data, events or feed", () => {
  assert.doesNotMatch(JSON.stringify(WATCH_CARDS), PATTERN);
  for (const e of deriveEvents(WATCH_CARDS)) assert.doesNotMatch(e.label, PATTERN, e.id);
  assert.doesNotMatch(buildRss(WATCH_CARDS, WATCH_BOTS), PATTERN);
});

test("morning briefing keeps only its non-personality cards", () => {
  const morning = WATCH_CARDS.filter((c) => c.bot === "morning");
  assert.equal(morning.length, 6);
  assert.ok(morning.every((c) => c.section === "Overnight news"));
  assert.ok(WATCH_BOTS.some((b) => b.id === "morning"));
});

test("no personality handle or name in web source", () => {
  const src = ["app", "components", "lib", "test"].flatMap((d) =>
    files(join(ROOT, d), (p) => /\.(tsx?|css|json)$/.test(p)),
  );
  assert.ok(src.length > 20);
  for (const path of src) {
    if (path.endsWith(SELF)) continue;
    const hit = PATTERN.exec(readFileSync(path, "utf8"));
    assert.equal(hit, null, `${path}: ${hit?.[0]}`);
  }
});

test("no personality handle or name in the build output (when built)", () => {
  const out = [join(ROOT, ".next/server/app"), join(ROOT, ".next/static")].flatMap((d) =>
    files(d, (p) => /\.(html|rsc|body|js|json|meta|segment\.rsc)$/.test(p)),
  );
  for (const path of out) {
    const hit = PATTERN.exec(readFileSync(path, "latin1"));
    assert.equal(hit, null, `${path}: ${hit?.[0]}`);
  }
});
