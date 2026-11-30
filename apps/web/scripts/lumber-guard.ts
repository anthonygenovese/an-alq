// SPDX-License-Identifier: MIT
/**
 * Lumber lock guard. Wired into the web build (package.json "build"), so a failure stops
 * `pnpm build` on Vercel (no deployment) and `pnpm -r build` in CI:
 *
 *   node --experimental-strip-types scripts/lumber-guard.ts source   # before next build
 *   node --experimental-strip-types scripts/lumber-guard.ts output   # after next build
 *
 * source: (a) Lumber must be `locked: true` in WATCH_BOTS; the teaser privacy strip
 *         (TEASER_BLOCKED) must still cover every employer and Geno; (c) the Lumber page and
 *         components must have no input, form, unlock button, password or sign-in.
 * output: (b) no non-teaser Lumber text in the built pages, RSC payloads, feed.xml or static
 *         JS (sentinels taken from every Lumber card, minus the teaser), no employer names
 *         anywhere, no "Geno" on /lumber, and /lumber has its popup and nothing to type into.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { WATCH_BOTS, isLocked, type WatchBot, type WatchCard } from "../lib/watch/bots.ts";
import { WATCH_CARDS } from "../lib/watch/data.ts";
import {
  LUMBER_LOCK_COPY,
  TEASER_BLOCKED,
  buildLumberArticle,
  lumberTeaser,
} from "../lib/watch/lumber-article.ts";

export const ROOT = fileURLToPath(new URL("..", import.meta.url));

/** Employer names from Lumber briefings. Never in any built output. */
export const EMPLOYERS = /\b(?:FEA|J\.\s?D\.\s?Irving|Irving|Schwaiger|ACOFORAG)\b/;
/** Names the teaser strip must keep blocking. */
export const MUST_BLOCK = ["FEA", "Irving", "J.D. Irving", "Schwaiger", "Geno"];

/** Files whose markup is checked for unlock affordances. */
export const LUMBER_SOURCES = [
  "app/lumber/page.tsx",
  "components/lumber-locked.tsx",
  "components/lumber-article.tsx",
  "components/restricted-modal.tsx",
];
const UNLOCK_MARKUP =
  /<(?:input|form|textarea|select)\b|type=["']password["']|\bpassword\b|sign[ -]?in|log[ -]?in|\bunlock\b/i;

/** Code without comments, so "no unlock, no sign-in" in a doc comment is not a hit. */
export function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
}

/** Every string a locked build may show for Lumber. */
export function teaserStrings(cards: readonly WatchCard[] = WATCH_CARDS): string[] {
  const t = lumberTeaser(buildLumberArticle(cards.filter((c) => c.bot === "lumber")));
  return [t.headline, t.deck, t.lede, t.byline, t.dateline, ...Object.values(LUMBER_LOCK_COPY)];
}

/**
 * Sentinels: from every Lumber card body and title, 3 short ASCII windows (start, middle, end)
 * that are not part of any teaser string. They change when the data changes, so the guard
 * follows each weekly refresh without a hand-kept list.
 */
export function lumberSentinels(cards: readonly WatchCard[] = WATCH_CARDS): string[] {
  const teaser = teaserStrings(cards).join("\n");
  const out = new Set<string>();
  for (const card of cards.filter((c) => c.bot === "lumber")) {
    for (const text of [card.body, card.title ?? ""]) {
      if (text.length < 40) continue;
      for (const at of [0.15, 0.5, 0.8]) {
        let start = Math.floor(text.length * at);
        start = text.indexOf(" ", start) + 1 || start;
        const win = text.slice(start, start + 26).trim();
        if (win.length >= 18 && /^[\x20-\x7e]+$/.test(win) && !teaser.includes(win)) out.add(win);
      }
    }
  }
  return [...out];
}

export function checkSource(
  opts: { bots?: readonly WatchBot[]; blocked?: RegExp; read?: (path: string) => string } = {},
): string[] {
  const bots = opts.bots ?? WATCH_BOTS;
  const blocked = opts.blocked ?? TEASER_BLOCKED;
  const read = opts.read ?? ((p: string) => readFileSync(join(ROOT, p), "utf8"));
  const problems: string[] = [];
  if (!isLocked("lumber", bots)) problems.push("(a) Lumber is not locked in WATCH_BOTS");
  for (const name of MUST_BLOCK)
    if (!blocked.test(`x ${name} x`)) problems.push(`privacy strip no longer blocks "${name}"`);
  for (const path of LUMBER_SOURCES) {
    const src = stripComments(read(path));
    const hit = UNLOCK_MARKUP.exec(src);
    if (hit) problems.push(`(c) ${path}: unlock affordance "${hit[0]}"`);
    const buttons = src.match(/<button\b/g)?.length ?? 0;
    const allowed = path === "components/restricted-modal.tsx" ? 1 : 0;
    if (buttons > allowed)
      problems.push(`(c) ${path}: ${buttons} <button>, ${allowed} allowed (Close)`);
  }
  const page = read("app/lumber/page.tsx");
  if (!/isLocked\("lumber"\)/.test(page) || !/<LumberLocked\b/.test(page))
    problems.push("(c) app/lumber/page.tsx no longer renders the locked teaser when locked");
  return problems;
}

function files(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}

/** Built pages, RSC payloads, feed.xml body and segments, plus every static (client) file. */
export function outputFiles(next: string = join(ROOT, ".next")): string[] {
  return [...files(join(next, "server/app")), ...files(join(next, "static"))].filter((p) =>
    /\.(?:html|rsc|body|meta|js|css|json|txt)$/.test(p),
  );
}

export function checkOutput(
  next: string = join(ROOT, ".next"),
  sentinels: readonly string[] = lumberSentinels(),
): string[] {
  const list = outputFiles(next);
  if (!list.some((p) => p.endsWith("lumber.html"))) return [`(b) no build output at ${next}`];
  const problems: string[] = [];
  for (const path of list) {
    const body = readFileSync(path, "utf8");
    const rel = path.slice(next.length + 1);
    for (const s of sentinels)
      if (body.includes(s)) problems.push(`(b) ${rel}: Lumber text "${s}"`);
    const emp = EMPLOYERS.exec(body);
    if (emp) problems.push(`(b) ${rel}: employer name "${emp[0]}"`);
    if (/(?:^|\/)lumber(?:\.|\/|$)/.test(rel) && /\bGeno\b/.test(body))
      problems.push(`(b) ${rel}: "Geno" on /lumber`);
  }
  const html = readFileSync(join(next, "server/app/lumber.html"), "utf8");
  if (!html.includes('role="dialog"')) problems.push("(c) /lumber has no access popup");
  if (/<(?:input|textarea|select|form)\b/i.test(html))
    problems.push("(c) /lumber has an input or form");
  if (/password|sign[ -]?in|\bunlock\b/i.test(html))
    problems.push("(c) /lumber mentions password, sign-in or unlock");
  const buttons = [...html.matchAll(/<button\b[^>]*class="([^"]*)"/g)].map((m) => m[1] ?? "");
  const odd = buttons.filter((c) => !/\b(?:theme-toggle|restricted-modal-close)\b/.test(c));
  if (odd.length) problems.push(`(c) /lumber has unexpected buttons: ${odd.join(", ")}`);
  return problems;
}

function main(mode: string | undefined) {
  const problems = mode === "output" ? checkOutput() : mode === "source" ? checkSource() : null;
  if (!problems) throw new Error("usage: lumber-guard.ts source|output");
  if (problems.length) {
    process.stderr.write(`Lumber lock guard FAILED (${mode}):\n- ${problems.join("\n- ")}\n`);
    process.exit(1);
  }
  process.stdout.write(`Lumber lock guard ok (${mode})\n`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main(process.argv[2]);
