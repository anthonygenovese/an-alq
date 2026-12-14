// SPDX-License-Identifier: MIT
import { execFileSync } from "node:child_process";
import { generateKeyPairSync, type KeyObject } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import {
  allowedSignersLine,
  finalizeRecord,
  keyIdOf,
  prepareRecord,
  signEd25519,
  writeRecordFile,
  type ClearanceRecord,
  type Verdict,
} from "../src/index.js";

export const CARD = "demo-card";
export const DATA = "fixtures/demo/data.json";
export const WAVE = "fixtures/demo/wave.ts";
export const HELPER = "fixtures/demo/helper.ts";
export const OFF = { commitSignature: "off" } as const;

export interface Fixture {
  root: string;
  privateKey: KeyObject;
  publicKey: KeyObject;
  keyId: string;
  cleanup: () => void;
}

export function put(root: string, rel: string, contents: string): void {
  const full = join(root, rel);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, contents);
}

export function manifestFor(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    schema_version: "an-alq-clearance-manifest/1",
    card_id: CARD,
    emitter_data_paths: [DATA],
    waveform_paths: [HELPER, WAVE],
    metadata: { title: "Demo card", labels: ["illustrative"] },
    ...overrides,
  };
}

export function makeFixture(extraAllowedLines = ""): Fixture {
  const root = mkdtempSync(join(tmpdir(), "maglev-test-"));
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  put(root, "pnpm-workspace.yaml", "packages: []\n");
  put(root, DATA, '{\n  "gain": 1,\n  "name": "demo"\n}\n');
  put(root, HELPER, "export const helper = (n: number): number => n * 3;\n");
  put(root, WAVE, 'import { helper } from "./helper.js";\nexport const wave = helper(2);\n');
  put(root, "clearance/manifests/" + CARD + ".json", JSON.stringify(manifestFor(), null, 2) + "\n");
  put(
    root,
    "clearance/allowed_signers",
    "# throwaway test key\n" +
      allowedSignersLine(publicKey, "red-team", ["git", "an-alq-clearance"]) +
      extraAllowedLines,
  );
  return {
    root,
    privateKey,
    publicKey,
    keyId: keyIdOf(publicKey),
    cleanup: () => rmSync(root, { recursive: true, force: true }),
  };
}

export function stamp(
  fx: Fixture,
  options: {
    verdict?: Verdict;
    reason?: string;
    key?: KeyObject;
    cardId?: string;
    keyId?: string;
  } = {},
): ClearanceRecord {
  const { unsigned, payload } = prepareRecord({
    root: fx.root,
    cardId: options.cardId ?? CARD,
    verdict: options.verdict ?? "cleared",
    reviewer: "AN-ALQ Red Team",
    findingsRef: "reports/demo.md",
    gitCommit: "a".repeat(40),
    sigAlg: "ed25519",
    signerKeyId: options.keyId ?? fx.keyId,
    ...(options.reason !== undefined ? { reason: options.reason } : {}),
  });
  const record = finalizeRecord(unsigned, signEd25519(payload, options.key ?? fx.privateKey));
  writeRecordFile(fx.root, record);
  return record;
}

const GIT_ENV = {
  PATH: process.env["PATH"] ?? "/usr/bin:/bin",
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_NOSYSTEM: "1",
};

export function git(root: string, ...args: string[]): string {
  return execFileSync("git", args, { cwd: root, encoding: "utf8", env: GIT_ENV }).trim();
}

export function gitInit(root: string): void {
  git(root, "init", "-q", "-b", "main");
}

/** Throwaway SSH key made inside dir only. Returns the private key path and the public line. */
export function sshKey(dir: string, name: string): { path: string; pub: string } {
  const path = join(dir, name);
  execFileSync("ssh-keygen", ["-q", "-t", "ed25519", "-N", "", "-C", name, "-f", path], {
    env: GIT_ENV,
  });
  const pub = execFileSync("cat", [path + ".pub"], { encoding: "utf8" }).trim();
  return { path, pub };
}

export function gitCommitAll(root: string, message: string, signingKey?: string): void {
  git(root, "add", "-A");
  const args = ["-c", "user.name=tester", "-c", "user.email=tester@example.invalid"];
  if (signingKey)
    args.push(
      "-c",
      "gpg.format=ssh",
      "-c",
      "user.signingkey=" + signingKey,
      "commit",
      "-q",
      "-S",
      "-m",
      message,
    );
  else args.push("commit", "-q", "--no-gpg-sign", "-m", message);
  git(root, ...args);
}
