// SPDX-License-Identifier: MIT
import { generateKeyPairSync } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  symlinkSync,
  writeFileSync,
  copyFileSync,
} from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CardGroundedError,
  assertLaunchable,
  checkClearance,
  computeCardHashes,
  computeRecordHash,
  finalizeRecord,
  keyIdOf,
  launchCard,
  prepareRecord,
  signEd25519,
  writeRecordFile,
} from "../src/index.js";
import {
  CARD,
  DATA,
  HELPER,
  OFF,
  WAVE,
  makeFixture,
  manifestFor,
  put,
  stamp,
  type Fixture,
} from "./helpers.js";

let fx: Fixture;
afterEach(() => fx?.cleanup());

const gate = (options: Parameters<typeof checkClearance>[1] = {}) =>
  checkClearance(CARD, { root: fx.root, ...OFF, ...options });
const recordDir = () => join(fx.root, "clearance/records", CARD);

describe("cleared and grounded", () => {
  it("a signed clearance on unchanged files rides", () => {
    fx = makeFixture();
    stamp(fx);
    expect(gate()).toMatchObject({ status: "cleared", cardVersion: 1 });
  });

  it("no record, and no manifest, ground the card", () => {
    fx = makeFixture();
    expect(gate()).toMatchObject({ status: "grounded", reason: "no_clearance" });
    expect(checkClearance("other-card", { root: fx.root, ...OFF })).toMatchObject({
      reason: "no_clearance",
    });
  });

  it("a 1-byte emitter data change grounds, and reverting restores", () => {
    fx = makeFixture();
    stamp(fx);
    const original = readFileSync(join(fx.root, DATA), "utf8");
    put(fx.root, DATA, original.replace('"gain": 1', '"gain": 2'));
    expect(gate()).toMatchObject({ status: "grounded", reason: "data_mismatch" });
    put(fx.root, DATA, original);
    expect(gate().status).toBe("cleared");
  });

  it("key order and spacing in the data file do not ground; the value does", () => {
    fx = makeFixture();
    stamp(fx);
    put(fx.root, DATA, '{"name":"demo","gain":1}');
    expect(gate().status).toBe("cleared");
  });

  it("any waveform code change grounds, even a space or a comment", () => {
    fx = makeFixture();
    stamp(fx);
    const original = readFileSync(join(fx.root, HELPER), "utf8");
    for (const edit of [original.replace("n * 3", "n * 4"), original + " ", original + "// ok\n"]) {
      put(fx.root, HELPER, edit);
      expect(gate()).toMatchObject({ status: "grounded", reason: "code_mismatch" });
    }
    put(fx.root, HELPER, original);
    expect(gate().status).toBe("cleared");
  });

  it("CRLF line endings do not ground", () => {
    fx = makeFixture();
    stamp(fx);
    put(fx.root, WAVE, readFileSync(join(fx.root, WAVE), "utf8").replace(/\n/g, "\r\n"));
    expect(gate().status).toBe("cleared");
  });

  it("a metadata change grounds", () => {
    fx = makeFixture();
    stamp(fx);
    put(
      fx.root,
      "clearance/manifests/" + CARD + ".json",
      JSON.stringify(manifestFor({ metadata: { title: "Changed", labels: ["illustrative"] } })),
    );
    const verdict = gate();
    expect(verdict.status).toBe("grounded");
    expect(verdict.mismatches).toContain("metadata_mismatch");
  });

  it("a deleted, added or swapped covered file grounds", () => {
    fx = makeFixture();
    stamp(fx);
    const manifestPath = "clearance/manifests/" + CARD + ".json";
    const original = readFileSync(join(fx.root, manifestPath), "utf8");
    put(fx.root, "fixtures/demo/extra.ts", "export {};\n");
    put(
      fx.root,
      manifestPath,
      JSON.stringify(manifestFor({ waveform_paths: ["fixtures/demo/extra.ts", HELPER, WAVE] })),
    );
    expect(gate()).toMatchObject({ status: "grounded", reason: "code_mismatch" });
    put(fx.root, manifestPath, original);
    expect(gate().status).toBe("cleared");
    writeFileSync(join(fx.root, HELPER), "");
    put(fx.root, HELPER, "");
    expect(gate().status).toBe("grounded");
    expect(computeCardHashes(fx.root, CARD).hashes.content_hash).toHaveLength(64);
  });

  it("a missing covered file grounds", () => {
    fx = makeFixture();
    stamp(fx);
    put(fx.root, "elsewhere/x.txt", "x");
    put(
      fx.root,
      "clearance/manifests/" + CARD + ".json",
      JSON.stringify(manifestFor({ emitter_data_paths: ["fixtures/demo/gone.json"] })),
    );
    expect(gate()).toMatchObject({ status: "grounded" });
    expect(["data_mismatch", "schema_invalid"]).toContain(gate().reason);
  });

  it("re-clearing after a change restores, and keeps the old record", () => {
    fx = makeFixture();
    const first = stamp(fx);
    put(fx.root, DATA, '{"gain":2,"name":"demo"}');
    expect(gate().status).toBe("grounded");
    const second = stamp(fx);
    expect(second).toMatchObject({ card_version: 2, prev_record: first.record_hash });
    expect(gate()).toMatchObject({ status: "cleared", cardVersion: 2 });
    expect(readdirSync(recordDir())).toHaveLength(2);
    expect(gate({ cardVersion: 1 })).toMatchObject({
      status: "grounded",
      reason: "version_mismatch",
    });
    expect(gate({ cardVersion: 2 }).status).toBe("cleared");
  });
});

describe("malformed records fail closed", () => {
  function onlyRecordFile(): string {
    const [name] = readdirSync(recordDir());
    return join(recordDir(), name ?? "");
  }

  it.each([
    ["not JSON", () => "{ nope"],
    [
      "an extra field",
      (text: string) => text.replace('"reason": null', '"reason": null,\n  "extra": 1'),
    ],
    [
      "a tampered content hash",
      (text: string) =>
        text.replace(
          /"content_hash": "[0-9a-f]/,
          (m) => m.slice(0, -1) + (m.endsWith("0") ? "1" : "0"),
        ),
    ],
    ["a duplicate key", (text: string) => text.replace("{", '{\n  "verdict": "cleared",')],
    ["an empty file", () => ""],
  ])("%s", (_name, mutate) => {
    fx = makeFixture();
    stamp(fx);
    const file = onlyRecordFile();
    writeFileSync(file, mutate(readFileSync(file, "utf8")));
    expect(gate()).toMatchObject({ status: "grounded", reason: "schema_invalid" });
  });

  it("an unexpected file in the records directory grounds", () => {
    fx = makeFixture();
    stamp(fx);
    put(fx.root, "clearance/records/" + CARD + "/notes.txt", "hi");
    expect(gate()).toMatchObject({ status: "grounded", reason: "schema_invalid" });
  });

  it("a record file named for another version or id grounds", () => {
    fx = makeFixture();
    const record = stamp(fx);
    const file = onlyRecordFile();
    copyFileSync(file, join(recordDir(), "7-" + record.record_id + ".json"));
    expect(gate()).toMatchObject({ status: "grounded", reason: "schema_invalid" });
  });

  it("a symlink pointing outside the repo grounds", () => {
    fx = makeFixture();
    stamp(fx);
    put(fx.root, "../maglev-outside.json", "{}");
    symlinkSync(
      join(fx.root, "..", "maglev-outside.json"),
      join(recordDir(), "2-" + "0".repeat(8) + "-0000-4000-8000-" + "0".repeat(12) + ".json"),
    );
    expect(gate().status).toBe("grounded");
  });
});

describe("a clearance counts only with a verified Red Team signature", () => {
  it("a record signed by a key that is not pinned is forged", () => {
    fx = makeFixture();
    const attacker = generateKeyPairSync("ed25519");
    // The attacker claims the pinned key id but signs with their own key.
    stamp(fx, { key: attacker.privateKey });
    expect(gate()).toMatchObject({ status: "grounded", reason: "signature_invalid" });
  });

  it("an attacker's own key id is not an allowed signer", () => {
    fx = makeFixture();
    const attacker = generateKeyPairSync("ed25519");
    stamp(fx, { key: attacker.privateKey, keyId: keyIdOf(attacker.publicKey) });
    expect(gate()).toMatchObject({ status: "grounded", reason: "signature_invalid" });
  });

  it("editing a signed record and fixing its hash does not help", () => {
    fx = makeFixture();
    const record = stamp(fx, { verdict: "blocked", reason: "needs work" });
    expect(gate().reason).toBe("not_cleared");
    // Attacker flips the verdict and recomputes record_hash but cannot re-sign.
    const file = join(recordDir(), readdirSync(recordDir())[0] ?? "");
    const forged: Record<string, unknown> = { ...record, verdict: "cleared", reason: null };
    forged["record_hash"] = computeRecordHash(forged as never);
    writeFileSync(file, JSON.stringify(forged));
    expect(gate()).toMatchObject({ status: "grounded", reason: "signature_invalid" });
  });

  it("a record cannot move to another card", () => {
    fx = makeFixture();
    const record = stamp(fx);
    mkdirSync(join(fx.root, "clearance/records/other-card"), { recursive: true });
    copyFileSync(
      join(recordDir(), readdirSync(recordDir())[0] ?? ""),
      join(fx.root, "clearance/records/other-card", readdirSync(recordDir())[0] ?? ""),
    );
    put(
      fx.root,
      "clearance/manifests/other-card.json",
      JSON.stringify(manifestFor({ card_id: "other-card" })),
    );
    expect(record.card_id).toBe(CARD);
    expect(checkClearance("other-card", { root: fx.root, ...OFF })).toMatchObject({
      status: "grounded",
      reason: "schema_invalid",
    });
  });

  it("no pinned signer, or one without the clearance namespace, grounds", () => {
    fx = makeFixture();
    stamp(fx);
    writeFileSync(join(fx.root, "clearance/allowed_signers"), "# nobody\n");
    expect(gate()).toMatchObject({ status: "grounded", reason: "signature_invalid" });
    const line = readFileSync(join(fx.root, "clearance/allowed_signers"), "utf8");
    expect(line).toContain("nobody");
    writeFileSync(
      join(fx.root, "clearance/allowed_signers"),
      'rt namespaces="git" ssh-ed25519 AAAA\n',
    );
    expect(gate().status).toBe("grounded");
    expect(existsSync(join(fx.root, "clearance/allowed_signers"))).toBe(true);
  });
});

describe("verdicts, revocation and forks", () => {
  it("blocked and revoked cards are grounded, and a later clearance restores", () => {
    fx = makeFixture();
    stamp(fx);
    stamp(fx, { verdict: "revoked", reason: "new advisory" });
    expect(gate()).toMatchObject({ status: "grounded", reason: "not_cleared" });
    stamp(fx);
    expect(gate()).toMatchObject({ status: "cleared", cardVersion: 3 });
  });

  it("two records claiming the same prev_record ground the card", () => {
    fx = makeFixture();
    stamp(fx);
    const make = (): void => {
      const { unsigned, payload } = prepareRecord({
        root: fx.root,
        cardId: CARD,
        verdict: "cleared",
        reviewer: "AN-ALQ Red Team",
        findingsRef: "reports/demo.md",
        gitCommit: "a".repeat(40),
        sigAlg: "ed25519",
      });
      writeRecordFile(fx.root, finalizeRecord(unsigned, signEd25519(payload, fx.privateKey)));
    };
    make();
    expect(gate().status).toBe("cleared");
    // Prepare two siblings from the same head, then write both.
    const heads = [0, 1].map(() =>
      prepareRecord({
        root: fx.root,
        cardId: CARD,
        verdict: "cleared",
        reviewer: "AN-ALQ Red Team",
        findingsRef: "reports/demo.md",
        gitCommit: "a".repeat(40),
        sigAlg: "ed25519",
      }),
    );
    for (const { unsigned, payload } of heads) {
      writeRecordFile(fx.root, finalizeRecord(unsigned, signEd25519(payload, fx.privateKey)));
    }
    expect(gate()).toMatchObject({ status: "grounded", reason: "fork" });
  });
});

describe("launch wiring", () => {
  it("launchCard never runs the launcher for a grounded card", () => {
    fx = makeFixture();
    const launcher = vi.fn(() => "launched");
    expect(() => launchCard(CARD, launcher, { root: fx.root, ...OFF })).toThrow(CardGroundedError);
    expect(launcher).not.toHaveBeenCalled();
    stamp(fx);
    expect(launchCard(CARD, launcher, { root: fx.root, ...OFF })).toBe("launched");
    expect(launcher).toHaveBeenCalledTimes(1);
    expect(assertLaunchable(CARD, { root: fx.root, ...OFF }).status).toBe("cleared");
  });

  it("never throws, even on garbage input", () => {
    expect(checkClearance("../../etc/passwd")).toMatchObject({
      status: "grounded",
      reason: "gate_error",
    });
    expect(checkClearance(CARD, { root: "/nonexistent/maglev" }).status).toBe("grounded");
    expect(checkClearance("", { root: "/" }).status).toBe("grounded");
  });
});
