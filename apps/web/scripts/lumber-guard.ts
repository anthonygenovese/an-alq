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
    if (name === "node_modules") return [];
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}

const OUTPUT_EXT = /\.(?:html|rsc|body|meta|js|css|json|txt|prerender-fallback)$/;
const LUMBER_HTML = /(?:^|\/)lumber(?:\.prerender-fallback)?\.html$|(?:^|\/)lumber\/index\.html$/;

/**
 * Built pages, RSC payloads, feed.xml body and segments, plus every static (client) file.
 * Handles a plain `.next` build and a host adapter's output (Vercel's adapter may move
 * the dist dir or write prerenders to `.vercel/output`).
 */
export function outputFiles(next: string = join(ROOT, ".next")): string[] {
  // Build Output API layout (Vercel's adapter writes it to <distDir>/output or .vercel/output):
  // static files plus prerendered pages; the *.func bundles hold server code, so skip them.
  if (existsSync(join(next, "config.json")) || existsSync(join(next, "functions"))) {
    const prerenders = files(join(next, "functions")).filter(
      (p) => !/\.func\//.test(p) && /\.(?:html|rsc|body|meta|prerender-fallback)$/.test(p),
    );
    return [...files(join(next, "static")), ...prerenders].filter((p) => OUTPUT_EXT.test(p));
  }
  const roots = existsSync(join(next, "server/app"))
    ? [join(next, "server/app"), join(next, "static")]
    : [next];
  return roots.flatMap(files).filter((p) => OUTPUT_EXT.test(p));
}

/** Every place this build could have written its output, best first. */
export function distDirs(root: string = ROOT): string[] {
  const found = new Set<string>();
  if (process.env.LUMBER_GUARD_DIST) found.add(process.env.LUMBER_GUARD_DIST);
  found.add(join(root, ".next"));
  for (const name of existsSync(root) ? readdirSync(root) : []) {
    const dir = join(root, name);
    if (name !== "node_modules" && statSync(dir).isDirectory() && existsSync(join(dir, "BUILD_ID")))
      found.add(dir);
  }
  for (const dir of [...found]) found.add(join(dir, "output"));
  for (const base of [root, join(root, "../..")]) found.add(join(base, ".vercel/output"));
  return [...found].filter((d) => existsSync(d) && statSync(d).isDirectory());
}

function describe(root: string): string {
  const dirs = distDirs(root);
  if (!dirs.length) return "none found";
  return dirs
    .map((d) => {
      const lumber = files(d)
        .filter((p) => /lumber/.test(p.slice(d.length)))
        .slice(0, 12)
        .map((p) => p.slice(d.length + 1));
      const top = readdirSync(d).slice(0, 24).join(" ");
      return `${d}: ${top} [lumber files: ${lumber.join(" ") || "none"}]`;
    })
    .join("; ");
}

export function checkOutput(
  next?: string,
  sentinels: readonly string[] = lumberSentinels(),
): string[] {
  const candidates = next ? [next] : distDirs();
  let dist = "";
  let list: string[] = [];
  let lumberHtml = "";
  for (const dir of candidates) {
    const these = outputFiles(dir);
    const hit = these.find((p) => LUMBER_HTML.test(p));
    if (hit) {
      dist = dir;
      list = these;
      lumberHtml = hit;
      break;
    }
  }
  if (!lumberHtml)
    return [
      `(b) no /lumber page in the build output (fails closed). Looked in: ${next ?? describe(ROOT)}`,
    ];
  // Also scan any other output dir the host wrote (adapter output), so nothing slips by there.
  if (!next) for (const dir of candidates) if (dir !== dist) list = list.concat(outputFiles(dir));
  const problems: string[] = [];
  for (const path of list) {
    const body = readFileSync(path, "utf8");
    const owner = candidates.find((d) => path.startsWith(d + "/")) ?? dist;
    const rel = path.slice(owner.length + 1);
    for (const s of sentinels)
      if (body.includes(s)) problems.push(`(b) ${rel}: Lumber text "${s}"`);
    const emp = EMPLOYERS.exec(body);
    if (emp) problems.push(`(b) ${rel}: employer name "${emp[0]}"`);
    if (/(?:^|\/)lumber(?:\.|\/|$)/.test(rel) && /\bGeno\b/.test(body))
      problems.push(`(b) ${rel}: "Geno" on /lumber`);
  }
  const html = readFileSync(lumberHtml, "utf8");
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
