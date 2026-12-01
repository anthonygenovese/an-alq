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

test("the theme toggle still measures and repositions itself as on main", () => {
  const source = read("apps/web/components/theme-toggle.tsx");
  assert.match(source, /measureTogglePlacement/);
  assert.match(source, /visualViewport/);
  assert.match(source, /buttonRef/);
  assert.match(source, /translate3d/);
  assert.match(source, /addEventListener\("resize"/);
  assert.match(source, /className="theme-toggle"/);
  assert.equal(existsSync(path.join(repo, "apps/web/components/toggle-placement-dom.ts")), true);
  assert.equal(existsSync(path.join(repo, "apps/web/lib/toggle-placement.ts")), true);
  const tune = read("apps/web/components/tune-screen.tsx");
  assert.match(tune, /data-toggle-avoid/);
  assert.match(tune, /treats every <header> as an obstacle/);
});

test("the toggle keeps main's home slot, a shared gutter, and the glass fill", () => {
  const css = read("apps/web/app/globals.css");
  const watch = read("apps/web/components/watch.css");
  const tune = read("apps/web/components/tune.css");
  assert.match(css, /--theme-toggle-top:\s*calc\(env\(safe-area-inset-top,\s*0px\) \+ 70px\)/);
  assert.match(css, /--theme-toggle-right:\s*calc\(env\(safe-area-inset-right,\s*0px\) \+ 22px\)/);
  assert.match(
    css,
    /--theme-toggle-gutter:\s*calc\(env\(safe-area-inset-right,\s*0px\) \+ 128px\)/,
  );
  const block = css.match(/\.theme-toggle\s*\{[^}]*\}/)?.[0] ?? "";
  assert.match(block, /position:\s*fixed/);
  assert.match(block, /top:\s*var\(--theme-toggle-top\)/);
  assert.match(block, /right:\s*var\(--theme-toggle-right\)/);
  assert.match(block, /transform:\s*translate3d\(0,\s*0,\s*0\)/);
  assert.match(block, /min-width:\s*44px/);
  assert.match(block, /min-height:\s*44px/);
  assert.match(block, /padding:\s*0 14px 0 12px/);
  assert.match(block, /font-size:\s*11px/);
  assert.doesNotMatch(block, /\bopacity\s*:/);
  assert.match(
    css,
    /@media \(max-width: 860px\)\s*\{\s*\.theme-toggle\s*\{[^}]*top:\s*calc\(env\(safe-area-inset-top,\s*0px\) \+ 118px\)/,
  );
  assert.match(css, /\.nav\s*\{[^}]*padding-right:\s*var\(--theme-toggle-gutter\)/);
  assert.doesNotMatch(
    css,
    /@media \(max-width: 860px\)\s*\{\s*\.nav\s*\{[^}]*padding-right:\s*22px/,
  );
  assert.match(watch, /\.watch-top\s*\{[^}]*padding-right:\s*var\(--theme-toggle-gutter\)/);
  assert.match(watch, /\.watch-chips\s*\{[^}]*padding-right:\s*var\(--theme-toggle-gutter\)/);
  assert.doesNotMatch(watch, /\.watch-top\s*\{[^}]*padding-right:\s*0/);
  assert.match(tune, /\.tune-top\s*\{[^}]*padding-right:\s*var\(--theme-toggle-gutter\)/);
  assert.match(css, /html,\s*body\s*\{[^}]*overflow-x:\s*hidden/);
  assert.match(css, /\.shell\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/);
  assert.match(css, /\.nav-links\s*\{[^}]*min-width:\s*0/);
  assert.match(css, /--theme-toggle-fill:\s*rgba\(16,\s*22,\s*28,\s*0\.62\)/);
  assert.match(css, /--theme-toggle-fill:\s*rgba\(255,\s*255,\s*255,\s*0\.72\)/);
  assert.match(css, /-webkit-backdrop-filter:\s*blur\(20px\)\s*saturate\(1\.4\)/);
  assert.match(css, /(?<!-webkit-)backdrop-filter:\s*blur\(20px\)\s*saturate\(1\.4\)/);
});
