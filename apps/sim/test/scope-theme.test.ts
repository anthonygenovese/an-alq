// SPDX-License-Identifier: MIT
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * The waterfall box stays dark in light mode. A light-theme rule once painted `.scope` white,
 * so any frame where the canvas layer was not painted (before layout, while iOS rebuilt the
 * WebGL layer after a tab switch) showed a blank white box instead of a dark display.
 */
const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");

function rules(selectorPart: RegExp): string[] {
  return [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)]
    .filter((m) => selectorPart.test(m[1] ?? ""))
    .map((m) => `${m[1]}{${m[2]}}`);
}

describe("waterfall box in light mode", () => {
  it("no light-theme rule gives .scope, .scope-plot or the canvas a light background", () => {
    const light = rules(
      /html\[data-theme="light"\][^,{]*\.scope(?:-plot)?(?:\s+canvas)?\s*(?:,|$)/m,
    );
    for (const rule of light) expect(rule).not.toMatch(/background:\s*#fff/i);
  });
  it("the plot and canvas are pinned to the dark display colour", () => {
    expect(css).toMatch(/\.scope-plot \{[^}]*background: #05070b;/);
    expect(css).toMatch(/\.scope canvas \{[^}]*background: #05070b;/);
  });
});
