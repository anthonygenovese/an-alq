// SPDX-License-Identifier: MIT
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");

/** Body of the first `@media (max-width: <px>px) { ... }` block that contains `needle`. */
function mediaBlock(px: number, needle: string): string {
  const head = `@media (max-width: ${px}px) {`;
  let from = 0;
  for (;;) {
    const start = css.indexOf(head, from);
    if (start < 0) return "";
    let depth = 0;
    let end = start + head.length - 1;
    for (; end < css.length; end++) {
      if (css[end] === "{") depth++;
      else if (css[end] === "}" && --depth === 0) break;
    }
    const body = css.slice(start, end + 1);
    if (body.includes(needle)) return body;
    from = end;
  }
}

test("phones: trainer titles reserve the theme switch's strip (slot 22px in, up to 91px wide)", () => {
  const block = mediaBlock(860, ".shell-main .app > .top");
  const m =
    /\.shell-main \.app > \.top\s*\{[^}]*padding-right:\s*calc\([^)]*\)\s*\+\s*(\d+)px\)/.exec(
      block,
    );
  assert.ok(m, "padding-right rule for .shell-main .app > .top at max-width 860px");
  assert.ok(Number(m[1]) >= 22 + 91 + 8, `reserves ${m?.[1]}px`);
  assert.match(block, /\.theme-toggle\s*\{[^}]*top:[^}]*118px/);
});

test("the switch keeps a 44px tap target", () => {
  const rule = /\.theme-toggle\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
  assert.match(rule, /min-width:\s*44px/);
  assert.match(rule, /min-height:\s*44px/);
  assert.doesNotMatch(css, /\.theme-toggle\s*\{[^}]*display:\s*none/);
});

test("narrow phones: nav tabs can shrink so the page never runs wider than the screen", () => {
  const block = mediaBlock(420, ".nav-links a");
  assert.match(block, /min-width:\s*0/);
  assert.match(block, /padding-inline:\s*6px/);
});
