// SPDX-License-Identifier: MIT
/**
 * Regenerates the WATCH_CARDS array in lib/watch/data.ts from exported bot drops (a JSON file),
 * on a NEW local branch only. It never pushes, never opens a PR and never touches main or prod:
 * pushing the branch and opening the review PR stay manual steps for Geno.
 *
 *   node --experimental-strip-types scripts/refresh-watch-data.ts --export drops.json
 *   node --experimental-strip-types scripts/refresh-watch-data.ts --input drops.json [--check]
 *   node --experimental-strip-types scripts/refresh-watch-data.ts --input drops.json \
 *     --branch watch-refresh/2026-11-30 [--lumber-scope canada|all]
 *
 * Input format (docs/watch-data-refresh.md has the full spec):
 *   { "version": 1, "drops": [ { "bot", "briefingId", "briefingTitle", "briefingLabel",
 *     "publishedAt", "items": [ { "id"?, "section"?, "n"?, "title"?, "body",
 *     "sources": [ { "label", "url" } ], "sourceNote"?, "flag"?,
 *     "kind"?, "verdict"?, "notes"?, "aiWritten"? } ] } ] }
 *
 * Rules it enforces before writing anything:
 *   - Lumber lock: lib/watch/bots.ts must still have lumber locked (the flag is not data and is
 *     never changed here). Lumber cards stay in data.ts; the site keeps them off every page.
 *   - Civic Watch: civic drops are rejected; lib/watch/civic.ts (the samples) is never written.
 *   - No personalities: any handle or name from test/no-personalities.test.ts fails the run.
 *   - Dedupe: Spy/an-alq pairs are kept as originals in data.ts and collapsed at render time;
 *     the run prints the pairs that will collapse (lib/watch/dedupe.ts).
 *   - Every card: a known bot, an ET-offset timestamp, at least one https source, a valid flag,
 *     a unique id; no "restricted", "sample" or "locked" fields.
 *   - Lumber scope (--lumber-scope, default "canada"): only the Canadian thread of the week's
 *     Lumber Watch items is written (isCanadian below); "all" keeps every Lumber item.
 *   - Lumber privacy strip: the teaser built from the new Lumber cards must come from a
 *     paragraph that names no employer and not Geno (TEASER_BLOCKED), and the strip itself must
 *     still block every one of those names. Otherwise the run is refused.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { WATCH_BOTS, isLocked, type WatchBotId, type WatchCard } from "../lib/watch/bots.ts";
import { WATCH_CARDS } from "../lib/watch/data.ts";
import { dedupeWithPairs } from "../lib/watch/dedupe.ts";
import {
  LUMBER_EDITORIAL,
  TEASER_BLOCKED,
  buildLumberArticle,
  lumberTeaser,
} from "../lib/watch/lumber-article.ts";
import { EMPLOYERS, MUST_BLOCK } from "./lumber-guard.ts";

export type DropItem = {
  /** Optional; defaults to "<briefingId>-<n>" (or the item's position when n is null). */
  id?: string;
  section?: string | null;
  n?: number | null;
  title?: string | null;
  body: string;
  sources: { label: string; url: string }[];
  sourceNote?: string | null;
  flag?: WatchCard["flag"];
  kind?: WatchCard["kind"];
  verdict?: WatchCard["verdict"];
  notes?: readonly string[];
  aiWritten?: boolean;
  /** Optional region tag from the exporter, e.g. "Canada". Used by --lumber-scope only. */
  region?: string;
};
export type Drop = {
  bot: WatchBotId;
  briefingId: string;
  briefingTitle: string;
  briefingLabel: string;
  publishedAt: string;
  items: DropItem[];
};
export type DropsFile = { version: 1; drops: Drop[] };

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const DATA = `${ROOT}lib/watch/data.ts`;
const OPEN = "export const WATCH_CARDS: readonly WatchCard[] = [";
const ISO_ET = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?-0[45]:00$/;
const FLAGS = new Set([null, "unconfirmed", "unverified-claim"]);

/** The personality handles and names, read from the test that guards them (one source). */
export function personalityPattern(testSource: string): RegExp {
  const list = (name: string) => {
    const m = testSource.match(new RegExp(`const ${name} = \\[([\\s\\S]*?)\\];`));
    if (!m) throw new Error(`no ${name} list in no-personalities.test.ts`);
    return [...m[1]!.matchAll(/"([^"]+)"/g)].map((x) => x[1]!);
  };
  const words = [...list("HANDLES"), ...list("NAMES")];
  const esc = (v: string) => v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![A-Za-z0-9])(?:${words.map(esc).join("|")})(?![A-Za-z0-9])`, "i");
}

/** Copy optional review-card fields only when they are set, so omitted fields stay omitted. */
function reviewFields(
  value: Pick<WatchCard, "kind" | "verdict" | "notes" | "aiWritten">,
): Pick<WatchCard, "kind" | "verdict" | "notes" | "aiWritten"> {
  const out: Pick<WatchCard, "kind" | "verdict" | "notes" | "aiWritten"> = {};
  if (value.kind !== undefined) out.kind = value.kind;
  if (value.verdict !== undefined) out.verdict = value.verdict;
  if (value.notes !== undefined) out.notes = [...value.notes];
  if (value.aiWritten !== undefined) out.aiWritten = value.aiWritten;
  return out;
}

/** Current data.ts cards as a drops file (round-trips through dropsToCards). */
export function cardsToDrops(cards: readonly WatchCard[]): DropsFile {
  const drops = new Map<string, Drop>();
  for (const c of cards) {
    const drop = drops.get(c.briefingId) ?? {
      bot: c.bot,
      briefingId: c.briefingId,
      briefingTitle: c.briefingTitle,
      briefingLabel: c.briefingLabel,
      publishedAt: c.publishedAt,
      items: [],
    };
    drop.items.push({
      id: c.id,
      section: c.section,
      n: c.n,
      title: c.title,
      body: c.body,
      sources: c.sources.map((s) => ({ label: s.label, url: s.url })),
      sourceNote: c.sourceNote,
      flag: c.flag,
      ...reviewFields(c),
    });
    drops.set(c.briefingId, drop);
  }
  return { version: 1, drops: [...drops.values()] };
}

/** Card ids: "<briefingId>-<n>", or "<briefingId>-<position>" when the item has no number. */
export function dropsToCards(file: DropsFile): WatchCard[] {
  return file.drops.flatMap((d) =>
    d.items.map((item, index) => ({
      id: item.id ?? `${d.briefingId}-${item.n ?? index + 1}`,
      bot: d.bot,
      briefingId: d.briefingId,
      briefingTitle: d.briefingTitle,
      briefingLabel: d.briefingLabel,
      publishedAt: d.publishedAt,
      section: item.section ?? null,
      n: item.n ?? null,
      title: item.title ?? null,
      body: item.body,
      sources: item.sources.map((s) => ({ label: s.label, url: s.url })),
      sourceNote: item.sourceNote ?? null,
      flag: item.flag ?? null,
      ...reviewFields(item),
    })),
  );
}

/** Every rule above; returns the problems (empty means the drops can be written). */
export function checkDrops(
  file: DropsFile,
  opts: { personalities: RegExp; bots?: typeof WATCH_BOTS },
): string[] {
  const bots = opts.bots ?? WATCH_BOTS;
  const problems: string[] = [];
  if (file.version !== 1) problems.push(`unsupported version ${String(file.version)}`);
  if (!isLocked("lumber", bots)) problems.push("lumber is not locked in lib/watch/bots.ts");
  const ids = new Set<string>();
  for (const d of file.drops ?? []) {
    const where = d.briefingId ?? "(no briefingId)";
    if (!bots.some((b) => b.id === d.bot)) problems.push(`${where}: unknown bot "${d.bot}"`);
    if (d.bot === "civic") problems.push(`${where}: civic drops are not accepted (samples only)`);
    if (!ISO_ET.test(d.publishedAt ?? ""))
      problems.push(`${where}: publishedAt needs an ET offset`);
    if (!d.items?.length) problems.push(`${where}: no items`);
    for (const key of ["restricted", "sample", "civic", "alsoBy", "locked"])
      if (key in d) problems.push(`${where}: field "${key}" is not allowed`);
  }
  for (const card of dropsToCards(file)) {
    const raw = file.drops.find((d) => d.briefingId === card.briefingId)!;
    const item = raw.items.find(
      (i, idx) => (i.id ?? `${raw.briefingId}-${i.n ?? idx + 1}`) === card.id,
    );
    for (const key of ["restricted", "sample", "civic", "alsoBy", "locked"])
      if (item && key in item) problems.push(`${card.id}: field "${key}" is not allowed`);
    if (ids.has(card.id)) problems.push(`${card.id}: duplicate id`);
    ids.add(card.id);
    if (!card.body || card.body.length < 20) problems.push(`${card.id}: body too short`);
    if (!card.sources.length) problems.push(`${card.id}: needs at least one linked source`);
    for (const s of card.sources)
      if (!/^https:\/\/[^\s]+$/.test(s.url)) problems.push(`${card.id}: bad source URL ${s.url}`);
    if (!FLAGS.has(card.flag)) problems.push(`${card.id}: bad flag ${String(card.flag)}`);
    if (card.kind !== undefined && card.kind !== "briefing" && card.kind !== "red-team-review")
      problems.push(`${card.id}: bad kind ${String(card.kind)}`);
    if (card.verdict !== undefined && card.verdict !== "pass" && card.verdict !== "block")
      problems.push(`${card.id}: bad verdict ${String(card.verdict)}`);
    if (card.notes !== undefined && !card.notes.every((note) => typeof note === "string"))
      problems.push(`${card.id}: notes must be strings`);
    if (card.aiWritten !== undefined && typeof card.aiWritten !== "boolean")
      problems.push(`${card.id}: aiWritten must be a boolean`);
    if (opts.personalities.test(JSON.stringify(card)))
      problems.push(`${card.id}: names a blocked personality account`);
  }
  return problems;
}

export type LumberScope = "canada" | "all";

/**
 * The Canadian thread of Lumber Watch. An item is Canadian when ANY of these holds:
 *   1. its region tag is "Canada" (case-insensitive);
 *   2. its section or title is, or starts with, "Canada" or "Canadian";
 *   3. its title or body matches CANADA_KEYWORDS: Canada, Canadian, Ottawa, B.C./BC, British
 *      Columbia, Quebec/Québec, Ontario, Alberta, New Brunswick, Nova Scotia, Manitoba,
 *      Saskatchewan, Newfoundland, "softwood duties", "softwood lumber dispute", or a C$ amount.
 * Everything else (US futures and prices, Europe, Africa, Chile, ...) is left out.
 */
export const CANADA_KEYWORDS =
  /\b(?:Canada|Canadian|Ottawa|British Columbia|Quebec|Québec|Ontario|Alberta|New Brunswick|Nova Scotia|Manitoba|Saskatchewan|Newfoundland)\b|(?<![A-Za-z])B\.C\.|\bBC\b|\bsoftwood (?:duties|lumber dispute)\b|\bC\$\s?\d/;

export function isCanadian(item: Pick<DropItem, "region" | "section" | "title" | "body">): boolean {
  if (item.region && /^canada$/i.test(item.region.trim())) return true;
  for (const label of [item.section, item.title])
    if (label && /^canad(?:a|ian)\b/i.test(label.trim())) return true;
  return CANADA_KEYWORDS.test(`${item.title ?? ""}\n${item.body}`);
}

/** Keeps only the Canadian Lumber items for "canada"; other bots are untouched. */
export function applyLumberScope(file: DropsFile, scope: LumberScope): DropsFile {
  if (scope === "all") return file;
  const drops = file.drops
    .map((d) => (d.bot === "lumber" ? { ...d, items: d.items.filter(isCanadian) } : d))
    .filter((d) => d.items.length > 0);
  return { ...file, drops };
}

/**
 * The Lumber privacy strip, checked on the cards about to be written: the strip must block every
 * employer and Geno, and the teaser must come out clean and non-empty.
 */
export function checkLumberPrivacy(
  cards: readonly WatchCard[],
  blocked: RegExp = TEASER_BLOCKED,
): string[] {
  const problems: string[] = [];
  for (const name of MUST_BLOCK)
    if (!blocked.test(`x ${name} x`)) problems.push(`privacy strip no longer blocks "${name}"`);
  const lumber = cards.filter((c) => c.bot === "lumber");
  if (lumber.length === 0) return problems;
  const teaser = lumberTeaser(buildLumberArticle(lumber));
  const text = [teaser.headline, teaser.deck, teaser.lede].join("\n");
  if (!teaser.lede)
    problems.push("no Lumber paragraph clears the privacy strip; no teaser possible");
  if (blocked.test(text) || EMPLOYERS.test(text) || /\bGeno\b/.test(text))
    problems.push("the Lumber teaser would name an employer or Geno");
  return problems;
}

/** LUMBER_EDITORIAL cites card ids; after a refresh the headline and deck need rewriting. */
export function staleEditorial(cards: readonly WatchCard[]): string[] {
  const ids = new Set(cards.map((c) => c.id));
  return LUMBER_EDITORIAL.from.filter((id) => !ids.has(id));
}

const q = (v: string) => JSON.stringify(v);
const nul = (v: string | number | null) =>
  v === null ? "null" : typeof v === "number" ? String(v) : q(v);

function renderReviewFields(card: WatchCard): string {
  const lines: string[] = [];
  if (card.kind !== undefined) lines.push(`    kind: ${q(card.kind)},`);
  if (card.aiWritten !== undefined) lines.push(`    aiWritten: ${String(card.aiWritten)},`);
  if (card.verdict !== undefined) lines.push(`    verdict: ${q(card.verdict)},`);
  if (card.notes !== undefined)
    lines.push(`    notes: [${card.notes.map((note) => `\n      ${q(note)},`).join("")}\n    ],`);
  return lines.length ? `\n${lines.join("\n")}` : "";
}

/** TypeScript for the array body; prettier formats it afterwards. */
export function renderCards(cards: readonly WatchCard[]): string {
  return cards
    .map(
      (c) => `  {
    id: ${q(c.id)},
    bot: ${q(c.bot)},
    briefingId: ${q(c.briefingId)},
    briefingTitle: ${q(c.briefingTitle)},
    briefingLabel: ${q(c.briefingLabel)},
    publishedAt: ${q(c.publishedAt)},
    section: ${nul(c.section)},
    n: ${nul(c.n)},
    title: ${nul(c.title)},
    body: ${q(c.body)},
    sources: [${c.sources.map((s) => `\n      {\n        label: ${q(s.label)},\n        url: ${q(s.url)},\n      },`).join("")}\n    ],
    sourceNote: ${nul(c.sourceNote)},
    flag: ${nul(c.flag)},${renderReviewFields(c)}
  },`,
    )
    .join("\n");
}

/** data.ts with only the WATCH_CARDS array replaced; the header and helpers are kept. */
export function replaceCards(source: string, cards: readonly WatchCard[]): string {
  const start = source.indexOf(OPEN);
  if (start < 0) throw new Error("WATCH_CARDS array not found in data.ts");
  const end = source.indexOf("\n];\n", start);
  if (end < 0) throw new Error("end of WATCH_CARDS array not found in data.ts");
  return `${source.slice(0, start + OPEN.length)}\n${renderCards(cards)}${source.slice(end)}`;
}

const say = (line: string) => process.stdout.write(`${line}\n`);

function git(args: string[]): string {
  return execFileSync("git", args, { cwd: ROOT, encoding: "utf8" }).trim();
}

function main(argv: string[]) {
  const arg = (name: string) => {
    const i = argv.indexOf(name);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const exportTo = arg("--export");
  if (exportTo) {
    writeFileSync(exportTo, `${JSON.stringify(cardsToDrops(WATCH_CARDS), null, 2)}\n`);
    say(`wrote ${WATCH_CARDS.length} cards to ${exportTo}`);
    return;
  }
  const input = arg("--input");
  if (!input) throw new Error("pass --input drops.json (or --export out.json)");
  const file = JSON.parse(readFileSync(input, "utf8")) as DropsFile;
  const personalities = personalityPattern(
    readFileSync(`${ROOT}test/no-personalities.test.ts`, "utf8"),
  );
  const problems = checkDrops(file, { personalities });
  if (problems.length) {
    console.error(`refused: ${problems.length} problem(s)\n- ${problems.join("\n- ")}`);
    process.exit(1);
  }
  const scopeArg = arg("--lumber-scope") ?? "canada";
  if (scopeArg !== "canada" && scopeArg !== "all")
    throw new Error(`--lumber-scope must be canada or all, not ${scopeArg}`);
  const scoped = applyLumberScope(file, scopeArg);
  const cards = dropsToCards(scoped);
  const lumberIn = dropsToCards(file).filter((c) => c.bot === "lumber").length;
  const lumberOut = cards.filter((c) => c.bot === "lumber").length;
  say(`Lumber scope ${scopeArg}: ${lumberOut} of ${lumberIn} Lumber items kept`);
  const privacy = checkLumberPrivacy(cards);
  if (privacy.length) {
    console.error(`refused: ${privacy.join("; ")}`);
    process.exit(1);
  }
  const stale = staleEditorial(cards);
  if (stale.length)
    say(
      `note: rewrite LUMBER_EDITORIAL (lib/watch/lumber-article.ts) on this branch; it cites ${stale.join(", ")}`,
    );
  const { pairs } = dedupeWithPairs(cards);
  say(
    `${cards.length} cards from ${scoped.drops.length} drops; ${pairs.length} Spy/an-alq pair(s) will collapse`,
  );
  for (const [a, b] of pairs) say(`  collapse ${a} + ${b}`);
  if (argv.includes("--check")) return;

  const branch = arg("--branch");
  if (!branch) throw new Error("pass --branch <new-branch> (or --check for a dry run)");
  if (/^(main|master)$/.test(branch) || branch.startsWith("release"))
    throw new Error("refusing that branch name");
  if (git(["status", "--porcelain"])) throw new Error("working tree is not clean");
  if (git(["branch", "--list", branch])) throw new Error(`branch ${branch} already exists`);
  git(["switch", "-c", branch]);
  writeFileSync(DATA, replaceCards(readFileSync(DATA, "utf8"), cards));
  execFileSync("npx", ["prettier", "--write", DATA], { cwd: ROOT, stdio: "inherit" });
  git(["add", DATA]);
  git(["commit", "-m", `chore(web): refresh watch data from ${input.split("/").pop()}`]);
  say(
    `committed on ${branch}. Not pushed. Run the tests, then push the branch and open the review PR by hand.`,
  );
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1])
  main(process.argv.slice(2));
