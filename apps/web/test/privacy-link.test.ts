// SPDX-License-Identifier: MIT
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

function read(rel: string): string {
  return readFileSync(path.join(repo, rel), "utf8");
}

/** A link to the privacy page, whether written as JSX or an anchor. */
const PRIVACY_HREF = /href\s*=\s*(?:\{\s*)?["'`]\/privacy["'`]/g;

function privacyLinks(source: string): number {
  return source.match(PRIVACY_HREF)?.length ?? 0;
}

function sourceFiles(dir: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".next" || entry.name === "dist") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...sourceFiles(full));
    else if (/\.(tsx|ts)$/.test(entry.name) && !entry.name.endsWith(".test.ts")) found.push(full);
  }
  return found;
}

const layoutRel = "apps/web/app/layout.tsx";

/** Page body files. The footer link lives in the layout, so these must not add another. */
const pages: { name: string; files: string[] }[] = [
  {
    name: "homepage",
    files: ["apps/web/app/page.tsx", "apps/web/components/variant-frame.tsx"],
  },
  {
    name: "RANGE",
    files: [
      "apps/web/app/range/page.tsx",
      "apps/web/components/range-screen.tsx",
      "apps/sim/src/range.tsx",
    ],
  },
  {
    name: "MAP",
    files: [
      "apps/web/app/map/page.tsx",
      "apps/web/components/map-screen.tsx",
      "apps/sim/src/map.tsx",
    ],
  },
  {
    name: "TIERS",
    files: ["apps/web/app/tiers/page.tsx", "apps/web/components/tiers-screen.tsx"],
  },
  {
    name: "RELAY",
    files: [
      "apps/web/app/relay/page.tsx",
      "apps/web/components/relay-board.tsx",
      "apps/web/components/relay-live.tsx",
    ],
  },
  {
    name: "TUNE",
    files: ["apps/web/app/tune/page.tsx", "apps/web/components/tune-screen.tsx"],
  },
  {
    name: "FEED",
    files: [
      "apps/web/app/feed/page.tsx",
      "apps/web/components/feed-screen.tsx",
      "apps/web/components/watch-card.tsx",
    ],
  },
  {
    name: "owner views and calendar",
    files: [
      "apps/web/app/owner/relay/page.tsx",
      "apps/web/app/owner/feed/page.tsx",
      "apps/web/components/event-calendar.tsx",
      "apps/web/components/view-banner.tsx",
    ],
  },
  {
    name: "node detail",
    files: ["apps/sim/src/components/SkillMap.tsx"],
  },
];

test("each page has exactly one Privacy link, and it is the site footer", () => {
  const layout = read(layoutRel);
  assert.equal(privacyLinks(layout), 1);
  assert.match(
    layout,
    /<footer className="site-footer">\s*<Link href="\/privacy">Privacy<\/Link>\s*<\/footer>/,
  );

  for (const page of pages) {
    const extra = page.files.reduce((count, file) => count + privacyLinks(read(file)), 0);
    assert.equal(extra, 0, `${page.name} renders a Privacy link outside the footer`);
    assert.equal(privacyLinks(layout) + extra, 1, page.name);
  }
});

test("no other web or trainer source adds a Privacy link", () => {
  const roots = ["apps/web", "apps/sim"].map((dir) => path.join(repo, dir));
  const extras = roots
    .flatMap((dir) => sourceFiles(dir))
    .filter((file) => path.relative(repo, file) !== layoutRel)
    .filter((file) => privacyLinks(readFileSync(file, "utf8")) > 0)
    .map((file) => path.relative(repo, file));
  assert.deepEqual(extras, []);
});

test("the footer keeps its safe-area padding and the floating link is not rendered", () => {
  const css = read("apps/web/app/globals.css");
  const footer = css.match(/\.site-footer\s*\{[^}]*\}/)?.[0] ?? "";
  assert.match(footer, /env\(safe-area-inset-bottom/);
  assert.doesNotMatch(css, /\.privacy-float|\.privacy-spacer|privacy-link/);
  assert.equal(privacyLinks(read("apps/web/components/variant-frame.tsx")), 0);
});
