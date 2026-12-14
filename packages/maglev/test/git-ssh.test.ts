// SPDX-License-Identifier: MIT
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  checkClearance,
  finalizeRecord,
  parseAllowedSigners,
  prepareRecord,
  verifyPayloadSignature,
  writeRecordFile,
} from "../src/index.js";
import {
  CARD,
  DATA,
  makeFixture,
  put,
  git,
  gitCommitAll,
  gitInit,
  sshKey,
  type Fixture,
} from "./helpers.js";

/**
 * Real ssh-keygen and git, with throwaway keys made inside a temp dir. Nothing is read from or
 * written to ~/.ssh or any git config, and no key is kept in the repo.
 */

let fx: Fixture;
let keyDir: string;
afterEach(() => {
  fx?.cleanup();
  if (keyDir) rmSync(keyDir, { recursive: true, force: true });
});

function setup(): {
  redTeam: { path: string; pub: string };
  stranger: { path: string; pub: string };
} {
  keyDir = mkdtempSync(join(tmpdir(), "maglev-keys-"));
  const redTeam = sshKey(keyDir, "redteam");
  const stranger = sshKey(keyDir, "stranger");
  fx = makeFixture();
  const [type, blob] = redTeam.pub.split(" ");
  writeFileSync(
    join(fx.root, "clearance/allowed_signers"),
    'redteam namespaces="git,an-alq-clearance" ' + String(type) + " " + String(blob) + "\n",
  );
  gitInit(fx.root);
  return { redTeam, stranger };
}

/** Signs a record payload exactly as Red Team would: ssh-keygen -Y sign -n an-alq-clearance. */
function sshStamp(keyPath: string): void {
  const signers = parseAllowedSigners(
    readFileSync(join(fx.root, "clearance/allowed_signers"), "utf8"),
  );
  const { unsigned, payload } = prepareRecord({
    root: fx.root,
    cardId: CARD,
    verdict: "cleared",
    reviewer: "AN-ALQ Red Team",
    findingsRef: "reports/demo.md",
    gitCommit: "b".repeat(40),
    sigAlg: "ssh-ed25519",
  });
  const payloadFile = join(keyDir, unsigned.record_id + ".payload");
  writeFileSync(payloadFile, payload);
  execFileSync("ssh-keygen", ["-Y", "sign", "-n", "an-alq-clearance", "-f", keyPath, payloadFile], {
    stdio: "pipe",
  });
  const sig = readFileSync(payloadFile + ".sig", "utf8");
  const record = finalizeRecord(unsigned, Buffer.from(sig, "utf8").toString("base64"));
  expect(
    verifyPayloadSignature({
      payload,
      sigAlg: "ssh-ed25519",
      signature: record.signature,
      signerKeyId: record.signer_key_id,
      signers,
    }).ok,
  ).toBe(true);
  writeRecordFile(fx.root, record);
}

describe("ssh-keygen interop and signed commits", () => {
  it("accepts an ssh-keygen signature in the an-alq-clearance namespace", () => {
    const { redTeam } = setup();
    sshStamp(redTeam.path);
    expect(checkClearance(CARD, { root: fx.root, commitSignature: "off" }).status).toBe("cleared");
  });

  it("rejects an ssh signature made by a different key or in the wrong namespace", () => {
    const { redTeam, stranger } = setup();
    const signers = parseAllowedSigners(
      readFileSync(join(fx.root, "clearance/allowed_signers"), "utf8"),
    );
    const payloadFile = join(keyDir, "p.bin");
    writeFileSync(payloadFile, "payload");
    const sign = (key: string, ns: string): string => {
      rmSync(payloadFile + ".sig", { force: true });
      execFileSync("ssh-keygen", ["-Y", "sign", "-n", ns, "-f", key, payloadFile], {
        stdio: "pipe",
      });
      return Buffer.from(readFileSync(payloadFile + ".sig", "utf8")).toString("base64");
    };
    const keyId = signers[0]?.keyId ?? "";
    const check = (signature: string) =>
      verifyPayloadSignature({
        payload: new TextEncoder().encode("payload"),
        sigAlg: "ssh-ed25519",
        signature,
        signerKeyId: keyId,
        signers,
      }).ok;
    expect(check(sign(redTeam.path, "an-alq-clearance"))).toBe(true);
    expect(check(sign(stranger.path, "an-alq-clearance"))).toBe(false);
    expect(check(sign(redTeam.path, "git"))).toBe(false);
    expect(check(sign(redTeam.path, "file"))).toBe(false);
  });

  it("clears only when the adding commit is SSH-signed by the pinned key", () => {
    const { redTeam } = setup();
    sshStamp(redTeam.path);
    gitCommitAll(fx.root, "chore: clearance", redTeam.path);
    expect(checkClearance(CARD, { root: fx.root })).toMatchObject({ status: "cleared" });
  });

  it("grounds an unsigned commit, a commit signed by another key, an edited file and an untracked record", () => {
    const { redTeam, stranger } = setup();
    sshStamp(redTeam.path);
    expect(checkClearance(CARD, { root: fx.root })).toMatchObject({
      status: "grounded",
      reason: "unsigned_commit",
    });

    gitCommitAll(fx.root, "chore: unsigned clearance");
    expect(checkClearance(CARD, { root: fx.root })).toMatchObject({
      status: "grounded",
      reason: "unsigned_commit",
    });

    git(fx.root, "reset", "-q", "--soft", "HEAD~0");
    git(
      fx.root,
      "-c",
      "user.name=t",
      "-c",
      "user.email=t@e.invalid",
      "-c",
      "gpg.format=ssh",
      "-c",
      "user.signingkey=" + stranger.path,
      "commit",
      "-q",
      "--amend",
      "-S",
      "-m",
      "signed by stranger",
    );
    expect(checkClearance(CARD, { root: fx.root })).toMatchObject({
      status: "grounded",
      reason: "unsigned_commit",
    });

    git(
      fx.root,
      "-c",
      "user.name=t",
      "-c",
      "user.email=t@e.invalid",
      "-c",
      "gpg.format=ssh",
      "-c",
      "user.signingkey=" + redTeam.path,
      "commit",
      "-q",
      "--amend",
      "-S",
      "-m",
      "signed by red team",
    );
    expect(checkClearance(CARD, { root: fx.root }).status).toBe("cleared");

    put(fx.root, DATA, '{"gain":1,"name":"demo"}');
    expect(checkClearance(CARD, { root: fx.root }).status).toBe("cleared");

    const recordFile = git(fx.root, "ls-files", "clearance/records");
    writeFileSync(join(fx.root, recordFile), readFileSync(join(fx.root, recordFile), "utf8") + " ");
    expect(checkClearance(CARD, { root: fx.root })).toMatchObject({ status: "grounded" });
    git(fx.root, "checkout", "--", recordFile);
    expect(checkClearance(CARD, { root: fx.root }).status).toBe("cleared");

    git(fx.root, "rm", "-q", "--cached", recordFile);
    expect(checkClearance(CARD, { root: fx.root })).toMatchObject({
      status: "grounded",
      reason: "unsigned_commit",
    });
  });

  it("grounds a repo without git history for the record", () => {
    const { redTeam } = setup();
    rmSync(join(fx.root, ".git"), { recursive: true });
    sshStamp(redTeam.path);
    expect(checkClearance(CARD, { root: fx.root })).toMatchObject({
      status: "grounded",
      reason: "unsigned_commit",
    });
  });
});
