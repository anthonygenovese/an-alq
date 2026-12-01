// SPDX-License-Identifier: MIT
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

test("app error.tsx shows a message and a way back instead of a blank page", () => {
  const source = readFileSync(path.join(repo, "apps/web/app/error.tsx"), "utf8");
  assert.match(source, /^\/\/ SPDX-License-Identifier: MIT/m);
  assert.match(source, /["']use client["']/);
  assert.match(source, /Something went wrong/);
  assert.match(source, /reset\(\)/);
  assert.match(source, /href="\/"/);
  assert.doesNotMatch(source, /error\.message|error\.stack/);
});
