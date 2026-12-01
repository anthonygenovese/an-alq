// SPDX-License-Identifier: MIT
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

function read(rel: string): string {
  return readFileSync(path.join(repo, rel), "utf8");
}

test("/range has a noscript message and a no-JS reload path instead of a stuck loading line", () => {
  const page = read("apps/web/app/range/page.tsx");
  assert.match(page, /<noscript>/);
  assert.match(page, /needs JavaScript/);
  assert.match(page, /\.range-fallback\{display:none\}/);
  assert.match(page, /fallback=\{<RangeLoading \/>\}/);
  assert.match(page, /import "\.\/range\.css"/);

  const screen = read("apps/web/components/range-screen.tsx");
  assert.match(screen, /loading: \(\) => <RangeLoading \/>/);
  assert.match(screen, /className="range-route"/);

  const loading = read("apps/web/components/range-loading.tsx");
  assert.match(loading, /Opening the range…/);
  assert.match(loading, /className="range-slow"/);
  assert.match(loading, /<a href="">Reload the range<\/a>/);
  // Must work when the page's scripts never run: no hooks, no client directive.
  assert.doesNotMatch(loading, /["']use client["']|useEffect|useState|setTimeout/);

  const css = read("apps/web/app/range/range.css");
  const slow = css.match(/\.range-slow\s*\{[^}]*\}/)?.[0] ?? "";
  assert.match(slow, /visibility:\s*hidden/);
  assert.match(slow, /animation:\s*range-slow-reveal 0s linear 8s forwards/);
  assert.match(css, /@keyframes range-slow-reveal\s*\{\s*to\s*\{\s*visibility:\s*visible/);
});

test("/range has its own error boundary with a real reload and no error details", () => {
  const rel = "apps/web/app/range/error.tsx";
  assert.equal(existsSync(path.join(repo, rel)), true);
  const source = read(rel);
  assert.match(source, /^\/\/ SPDX-License-Identifier: MIT/m);
  assert.match(source, /["']use client["']/);
  assert.match(source, /window\.location\.reload\(\)/);
  assert.match(source, /reset\(\)/);
  assert.match(source, /href="\/"/);
  assert.doesNotMatch(source, /error\.message|error\.stack/);
});

test("safe-area insets pad the shell from a separate file loaded after globals.css", () => {
  const layout = read("apps/web/app/layout.tsx");
  assert.match(layout, /viewportFit: "cover"/);
  const globalsAt = layout.indexOf('import "./globals.css";');
  const safeAt = layout.indexOf('import "./safe-area.css";');
  assert.ok(globalsAt >= 0 && safeAt > globalsAt, "safe-area.css loads after globals.css");

  const safe = read("apps/web/app/safe-area.css");
  const shell = safe.match(/\.shell\s*\{[^}]*\}/)?.[0] ?? "";
  for (const edge of ["top", "right", "left"]) {
    assert.match(shell, new RegExp(`padding-${edge}:\\s*env\\(safe-area-inset-${edge}, 0px\\)`));
  }
  // The switch keeps its own inset-aware offsets in globals.css; this file must not restyle it.
  assert.doesNotMatch(safe, /\.theme-toggle\s*\{/);
  const globals = read("apps/web/app/globals.css");
  assert.match(globals, /--theme-toggle-top:\s*calc\(env\(safe-area-inset-top/);
  assert.match(globals, /--theme-toggle-right:\s*calc\(env\(safe-area-inset-right/);
});

test("phone /range keeps the sun switch's slot clear without pinning or resizing it", () => {
  const css = read("apps/web/app/range/range.css");
  // Not pinned, not resized, not restyled: the range file never targets the switch.
  assert.doesNotMatch(css, /\.theme-toggle/);
  // The <header class="top"> is an obstacle to the switch; a margin shrinks its box out of
  // the switch's column so the switch keeps production's slot beside it.
  const top = css.match(/\.range-route \.top\s*\{[^}]*\}/)?.[0] ?? "";
  assert.match(top, /margin-right:\s*var\(--theme-toggle-gutter\)/);
  assert.match(top, /min-height:\s*56px/);
  assert.doesNotMatch(top, /padding-right:\s*var\(--theme-toggle-gutter\)/);
});

test("phone /range fits the waterfall, timer and shortlist in one small viewport", () => {
  const css = read("apps/web/app/range/range.css");
  const scope = css.match(/\.range-route \.scope\s*\{[^}]*\}/)?.[0] ?? "";
  assert.match(scope, /height:\s*clamp\(/);
  assert.match(scope, /100svh/);
  assert.match(scope, /env\(safe-area-inset-top, 0px\)/);
  assert.match(scope, /env\(safe-area-inset-bottom, 0px\)/);
  assert.match(css, /\.range-route \.timer\s*\{[^}]*order:\s*1/);
  assert.match(css, /\.range-route \.classify\s*\{[^}]*order:\s*2/);
  // The training disclaimer stays on the page.
  assert.match(css, /\.range-route \.app > \.banner\s*\{[^}]*order:\s*3/);
  assert.doesNotMatch(css, /\.banner\s*\{[^}]*display:\s*none/);
  // Everything phone-only sits inside a max-width query scoped to .range-route.
  assert.match(css, /@media \(max-width: 860px\)\s*\{\s*\.range-route \.app/);
});
