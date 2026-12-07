// SPDX-License-Identifier: MIT
/**
 * The Lumber lock guard (scripts/lumber-guard.ts) that runs before and after `next build`, and
 * the refresh script's Lumber rules: lock, privacy strip and the --lumber-scope canada filter.
 */
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { WATCH_BOTS } from "../lib/watch/bots.ts";
import { WATCH_CARDS } from "../lib/watch/data.ts";
import {
  LUMBER_SOURCES,
  ROOT,
  checkOutput,
  checkSource,
  lumberSentinels,
  teaserStrings,
} from "../scripts/lumber-guard.ts";
import {
  applyLumberScope,
  cardsToDrops,
  checkDrops,
  checkLumberPrivacy,
  dropsToCards,
  isCanadian,
  personalityPattern,
} from "../scripts/refresh-watch-data.ts";

const unlocked = WATCH_BOTS.map((b) => (b.id === "lumber" ? { ...b, locked: false } : b));
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");

test("guard (source) passes on this branch and is wired into the web build", () => {
  assert.deepEqual(checkSource(), []);
  const pkg = JSON.parse(read("package.json")) as { scripts: Record<string, string> };
  assert.match(
    pkg.scripts.build!,
    /^pnpm guard:lumber source && .*next build && pnpm guard:lumber output$/,
  );
  assert.match(pkg.scripts["guard:lumber"]!, /scripts\/lumber-guard\.ts/);
});

test("(a) guard fails when Lumber is unlocked", () => {
  assert.ok(checkSource({ bots: unlocked }).some((p) => p.startsWith("(a)")));
});

test("guard fails when the privacy strip stops blocking an employer or Geno", () => {
  const weak = /\b(?:FEA|Irving)\b/i;
  const problems = checkSource({ blocked: weak });
  assert.ok(problems.some((p) => /Schwaiger/.test(p)));
  assert.ok(problems.some((p) => /Geno/.test(p)));
});

test("(c) guard fails on an input, form, password, sign-in, unlock or extra button", () => {
  for (const bad of [
    "<input name=code />",
    "<form action=x>",
    '<input type="password" />',
    "<p>Sign in to read</p>",
    "<button>Unlock</button>",
    "<button>Read more</button>",
  ]) {
    const problems = checkSource({
      read: (p) => (p === "components/lumber-locked.tsx" ? `${read(p)}\n${bad}` : read(p)),
    });
    assert.ok(
      problems.some((x) => x.startsWith("(c)")),
      bad,
    );
  }
  // A doc comment saying "no unlock, no sign-in" is not a hit.
  assert.deepEqual(
    checkSource({
      read: (p) => (p === LUMBER_SOURCES[1] ? `/* no unlock, no sign-in */\n${read(p)}` : read(p)),
    }),
    [],
  );
});

test("sentinels come from the hidden Lumber text and never from the teaser", () => {
  const sentinels = lumberSentinels();
  assert.ok(sentinels.length >= 15, String(sentinels.length));
  const teaser = teaserStrings().join("\n");
  const lumber = WATCH_CARDS.filter((c) => c.bot === "lumber")
    .map((c) => `${c.title}\n${c.body}`)
    .join("\n");
  for (const s of sentinels) {
    assert.ok(lumber.includes(s), s);
    assert.ok(!teaser.includes(s), s);
  }
});

function fakeBuild(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "lumber-guard-"));
  const clean =
    '<html><div role="dialog"></div><button class="theme-toggle">Dark</button>' +
    '<button class="restricted-modal-close">Close</button></html>';
  const all = { "server/app/lumber.html": clean, ...files };
  for (const [rel, body] of Object.entries(all)) {
    mkdirSync(join(dir, rel, ".."), { recursive: true });
    writeFileSync(join(dir, rel), body);
  }
  return dir;
}

test("(b) guard (output) catches hidden Lumber text, employers and Geno in any built file", () => {
  const s = lumberSentinels()[0]!;
  assert.deepEqual(checkOutput(fakeBuild({ "static/chunks/a.js": "ok" })), []);
  const cases: Record<string, string> = {
    "server/app/lumber.rsc": `x ${s} x`,
    "server/app/feed.html": `<p>${s}</p>`,
    "server/app/relay.rsc": `"body":"${s}"`,
    "server/app/feed.xml.body": "<item>Irving says</item>",
    "static/chunks/b.js": `const t="${s}"`,
    "server/app/lumber.segments/_full.segment.rsc": "Morning, Geno",
  };
  for (const [rel, body] of Object.entries(cases)) {
    const problems = checkOutput(fakeBuild({ [rel]: body }));
    assert.ok(
      problems.some((p) => p.startsWith("(b)")),
      rel,
    );
  }
});

test("(c) guard (output) catches an input, a sign-in or a stray button on /lumber", () => {
  for (const html of [
    '<div role="dialog"></div><input name="code">',
    '<div role="dialog"></div><p>Sign in</p>',
    '<div role="dialog"></div><button class="unlock-now">Go</button>',
    "<p>no popup</p>",
  ]) {
    const problems = checkOutput(fakeBuild({ "server/app/lumber.html": html }));
    assert.ok(
      problems.some((p) => p.startsWith("(c)")),
      html,
    );
  }
});

test("guard (output) fails closed with no /lumber page, and reads adapter (.vercel/output) builds", () => {
  const empty = mkdtempSync(join(tmpdir(), "lumber-guard-empty-"));
  assert.ok(checkOutput(empty).some((p) => p.includes("no /lumber page")));
  const s = lumberSentinels()[0]!;
  const vo = mkdtempSync(join(tmpdir(), "lumber-guard-vo-"));
  const page = '<div role="dialog"></div><button class="restricted-modal-close">Close</button>';
  const put = (rel: string, body: string) => {
    mkdirSync(join(vo, rel, ".."), { recursive: true });
    writeFileSync(join(vo, rel), body);
  };
  put("config.json", "{}");
  put("functions/lumber.prerender-fallback.html", page);
  put("functions/lumber.func/chunk.js", `server code may hold "${s}"`);
  put("static/_next/static/chunks/a.js", "ok");
  assert.deepEqual(checkOutput(vo), []);
  put("functions/feed.rsc.prerender-fallback", `"body":"${s}"`);
  assert.ok(checkOutput(vo).some((p) => p.startsWith("(b)")));
});

test("guard (output) passes on the real build, when one exists", () => {
  if (!existsSync(join(ROOT, ".next/server/app/lumber.html"))) return;
  assert.deepEqual(checkOutput(), []);
});

const personalities = personalityPattern(read("test/no-personalities.test.ts"));
const drops = () => JSON.parse(JSON.stringify(cardsToDrops(WATCH_CARDS)));

test("refresh script: refuses to run with Lumber unlocked", () => {
  assert.ok(
    checkDrops(drops(), { personalities, bots: unlocked }).some((p) =>
      /lumber is not locked/.test(p),
    ),
  );
  const f = drops();
  f.drops.find((d: { bot: string }) => d.bot === "lumber").items[0].locked = false;
  assert.ok(checkDrops(f, { personalities }).some((p) => /"locked" is not allowed/.test(p)));
});

test("refresh script: refuses Lumber without the privacy strip", () => {
  assert.deepEqual(checkLumberPrivacy(dropsToCards(drops())), []);
  // A weakened strip is refused.
  assert.ok(checkLumberPrivacy(WATCH_CARDS, /\bFEA\b/).some((p) => /no longer blocks/.test(p)));
  // Lumber items that all name an employer or Geno leave no clean teaser: refused.
  const named = WATCH_CARDS.filter((c) => c.bot === "lumber").map((c) => ({
    ...c,
    body: `Irving and Geno: ${c.body}`,
  }));
  assert.ok(checkLumberPrivacy(named).some((p) => /no Lumber paragraph clears/.test(p)));
});

test("canada filter: region tag, section/title label, or a keyword", () => {
  const item = (over: Record<string, unknown>) => ({
    section: null,
    title: null,
    body: "x",
    ...over,
  });
  assert.equal(isCanadian(item({ region: "Canada" })), true);
  assert.equal(isCanadian(item({ region: "canada " })), true);
  assert.equal(isCanadian(item({ section: "Canada" })), true);
  assert.equal(isCanadian(item({ title: "Canadian mills" })), true);
  for (const body of [
    "Ottawa released a strategy.",
    "Mills in B.C. curtailed.",
    "BC Interior sawmills.",
    "British Columbia stumpage.",
    "Quebec and Québec mills; Ontario; Alberta.",
    "New Brunswick's regulator.",
    "Nova Scotia, Manitoba, Saskatchewan, Newfoundland.",
    "US softwood duties stay at 35%.",
    "the softwood lumber dispute",
    "backed by C$6.5 billion",
    "Canada's first strategy",
  ])
    assert.equal(isCanadian(item({ body })), true, body);
  for (const body of [
    "CME lumber futures closed at $550.",
    "German pallet-lumber prices slipped.",
    "Uganda set a target in Kampala.",
    "Arauco's OSB line in Chile.",
    "BCE results and ABC Lumber news.",
    "The Canadarm2 is a robot arm.",
  ])
    assert.equal(isCanadian(item({ body })), false, body);
});

test("canada scope keeps only the Canadian Lumber thread; other bots and 'all' are untouched", () => {
  const f = drops();
  const canada = dropsToCards(applyLumberScope(f, "canada"));
  const lumber = canada.filter((c) => c.bot === "lumber").map((c) => c.id);
  assert.deepEqual(lumber, [
    "lumber-2026-12-04-4",
    "lumber-2026-12-04-5",
    "lumber-2026-11-30-2",
    "lumber-2026-11-30-5",
    "lumber-2026-12-05-3",
    "lumber-2026-12-05-4",
    "lumber-2026-12-03-evening-4",
    "lumber-2026-12-01-3",
    "lumber-2026-12-01-4",
    "lumber-2026-12-01-7",
    "lumber-2026-12-02-5",
    "lumber-2026-12-02-6",
  ]);
  assert.deepEqual(
    canada.filter((c) => c.bot !== "lumber"),
    dropsToCards(f).filter((c) => c.bot !== "lumber"),
  );
  assert.deepEqual(dropsToCards(applyLumberScope(f, "all")), dropsToCards(f));
  // The employer/Geno skip still applies: the Canadian teaser is clean.
  assert.deepEqual(checkLumberPrivacy(canada), []);
});
