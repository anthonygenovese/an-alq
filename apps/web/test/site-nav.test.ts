// SPDX-License-Identifier: MIT
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const webRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function cssFiles(dir: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".next") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...cssFiles(full));
    else if (entry.name.endsWith(".css")) found.push(full);
  }
  return found;
}

function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

/** Subject of a selector: the last compound, without pseudo-classes. */
function subject(selector: string): string {
  const compound = selector.trim().split(/\s+/).pop() ?? "";
  return compound.split(":")[0] ?? "";
}

type Axes = { x: string; y: string };

/** Last overflow shorthand / longhand wins, matching the cascade inside one rule. */
function finalOverflow(body: string): Axes | null {
  const re = /overflow(-x|-y)?\s*:\s*([^;]+)/g;
  let x: string | null = null;
  let y: string | null = null;
  for (const match of body.matchAll(re)) {
    const axis = match[1];
    const value = match[2]?.trim() ?? "";
    if (!axis) {
      const parts = value.split(/\s+/);
      x = parts[0] ?? null;
      y = parts[1] ?? parts[0] ?? null;
    } else if (axis === "-x") {
      x = value;
    } else {
      y = value;
    }
  }
  if (!x && !y) return null;
  return { x: x ?? "visible", y: y ?? "visible" };
}

function rules(css: string): { selector: string; body: string }[] {
  const found: { selector: string; body: string }[] = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  for (const match of css.matchAll(re)) {
    const selector = match[1]?.trim();
    const body = match[2];
    if (!selector || body === undefined) continue;
    if (selector.startsWith("@")) continue;
    found.push({ selector, body });
  }
  return found;
}

const STICKY_BREAKS = new Set(["hidden", "auto", "scroll"]);

function read(relative: string): string {
  return stripComments(readFileSync(path.join(webRoot, relative), "utf8"));
}

function ruleBody(css: string, selector: string): string {
  const exact = rules(css).find((rule) => rule.selector === selector);
  assert.ok(exact, `missing rule ${selector}`);
  return exact.body;
}

function decl(body: string, property: string): string {
  const re = new RegExp(`(?:^|;)\\s*${property}\\s*:\\s*([^;]+)`, "g");
  let last = "";
  for (const match of body.matchAll(re)) last = match[1]?.trim() ?? "";
  assert.ok(last, `missing ${property}`);
  return last;
}

test("the site header sticks to the top of the viewport", () => {
  const nav = ruleBody(read("app/globals.css"), ".nav");
  assert.equal(decl(nav, "position"), "sticky");
  assert.equal(decl(nav, "top"), "0");
  assert.equal(decl(nav, "z-index"), "20");
  assert.equal(decl(nav, "background"), "var(--bg)");
  assert.match(decl(nav, "padding-top"), /env\(safe-area-inset-top,\s*0px\)/);
  assert.equal(decl(nav, "align-self"), "start");
});

test("header, safe area, and the 57px content height still sum to one viewport", () => {
  const app = ruleBody(read("app/globals.css"), ".shell-main .app");
  assert.equal(decl(app, "min-height"), "calc(100dvh - 57px - env(safe-area-inset-top, 0px))");
});

test("the header stacks under the theme toggle and the range overlays", () => {
  const globals = read("app/globals.css");
  const intro = read("components/range-intro.css");
  const header = Number(decl(ruleBody(globals, ".nav"), "z-index"));
  const toggle = Number(decl(ruleBody(globals, ".theme-toggle"), "z-index"));
  const pause = Number(decl(ruleBody(intro, ".range-intro-pause,\n.range-den"), "z-index"));
  assert.ok(header > 0);
  assert.ok(toggle > header);
  assert.ok(pause > header);
});

test("no ancestor of the header scrolls in a way that releases sticky", () => {
  const ancestors = new Set(["html", "body", ".shell"]);
  const offenders: string[] = [];
  for (const file of cssFiles(webRoot)) {
    const css = stripComments(readFileSync(file, "utf8"));
    for (const rule of rules(css)) {
      for (const piece of rule.selector.split(",")) {
        if (!ancestors.has(subject(piece))) continue;
        const overflow = finalOverflow(rule.body);
        if (!overflow) continue;
        if (STICKY_BREAKS.has(overflow.x) || STICKY_BREAKS.has(overflow.y)) {
          offenders.push(
            `${path.relative(webRoot, file)} ${piece.trim()} -> ${overflow.x} ${overflow.y}`,
          );
        }
      }
    }
  }
  assert.deepEqual(offenders, []);
});
