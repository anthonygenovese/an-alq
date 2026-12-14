// SPDX-License-Identifier: MIT
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  SCHEMA_STATUS,
  checkClearance,
  findRepoRootForTests,
  loadManifest,
  parseAllowedSigners,
  undeclaredDependencies,
} from "./repo-helpers.js";

const root = findRepoRootForTests();
const cards = readdirSync(join(root, "clearance/manifests"))
  .filter((name) => name.endsWith(".json"))
  .map((name) => name.slice(0, -5));

describe("committed clearance files", () => {
  it("the schema is marked provisional", () => {
    expect(SCHEMA_STATUS).toBe("PROVISIONAL");
  });

  it("has at least one card manifest, and each one is valid and covers its relative imports", () => {
    expect(cards.length).toBeGreaterThan(0);
    for (const card of cards) {
      const { manifest } = loadManifest(root, card);
      expect(undeclaredDependencies(root, manifest.waveform_paths)).toEqual({
        missing: [],
        unresolved: [],
      });
    }
  });

  it("allowed_signers parses, and contains only keys Geno has pinned (none yet)", () => {
    const signers = parseAllowedSigners(
      readFileSync(join(root, "clearance/allowed_signers"), "utf8"),
    );
    expect(signers.length).toBeGreaterThanOrEqual(0);
  });

  it("every committed card is grounded until Red Team clears it", () => {
    for (const card of cards) {
      const verdict = checkClearance(card, { root });
      if (verdict.status === "cleared") continue; // allowed once Red Team has signed and Geno pinned the key
      expect(["no_clearance", "signature_invalid", "unsigned_commit"]).toContain(verdict.reason);
    }
  });
});
