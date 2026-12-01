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

test("the theme toggle no longer measures or repositions itself", () => {
  const source = read("apps/web/components/theme-toggle.tsx");
  assert.doesNotMatch(source, /toggle-placement|measureTogglePlacement|visualViewport|buttonRef/);
  assert.doesNotMatch(source, /translate3d|addEventListener\("resize"/);
  assert.match(source, /className="theme-toggle"/);
  assert.equal(existsSync(path.join(repo, "apps/web/components/toggle-placement-dom.ts")), false);
  assert.equal(existsSync(path.join(repo, "apps/web/lib/toggle-placement.ts")), false);
});

test("CSS pins the toggle to the top-right, with nav padding so it stays tappable", () => {
  const css = read("apps/web/app/globals.css");
  const block = css.match(/\.theme-toggle\s*\{[^}]*\}/)?.[0] ?? "";
  assert.match(block, /position:\s*fixed/);
  assert.match(block, /top:\s*calc\(env\(safe-area-inset-top,\s*0px\) \+ 7px\)/);
  assert.match(block, /right:\s*calc\(env\(safe-area-inset-right,\s*0px\) \+ 14px\)/);
  assert.match(block, /min-width:\s*44px/);
  assert.match(block, /min-height:\s*44px/);
  assert.doesNotMatch(css, /\.theme-toggle\s*\{[^}]*top:\s*calc\([^)]+118px/);
  assert.match(
    css,
    /\.nav\s*\{[^}]*padding-right:\s*calc\(env\(safe-area-inset-right,\s*0px\) \+ 128px\)/,
  );
  assert.match(css, /\.nav \.brand-link\s*\{[^}]*margin-right:\s*100px/);
});
