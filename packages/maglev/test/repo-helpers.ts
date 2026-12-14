// SPDX-License-Identifier: MIT
import { findRepoRoot } from "../src/gate.js";

export * from "../src/index.js";
export function findRepoRootForTests(): string {
  return findRepoRoot();
}
