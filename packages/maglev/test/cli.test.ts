// SPDX-License-Identifier: MIT
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { main } from "../src/cli.js";
import { signEd25519 } from "../src/index.js";
import { CARD, DATA, makeFixture, put, type Fixture } from "./helpers.js";

let fx: Fixture;
let work: string;
afterEach(() => {
  fx?.cleanup();
  if (work) rmSync(work, { recursive: true, force: true });
});

async function run(...argv: string[]): Promise<{ code: number; out: string; err: string }> {
  const out: string[] = [];
  const err: string[] = [];
  const code = await main(argv, {
    root: fx.root,
    out: (t) => out.push(t),
    err: (t) => err.push(t),
  });
  return { code, out: out.join("\n"), err: err.join("\n") };
}

function signFile(file: string): string {
  const out = file.replace(/\.payload$/, ".sig");
  writeFileSync(out, signEd25519(readFileSync(file), fx.privateKey));
  return out;
}

describe("maglev CLI", () => {
  it("prepare, sign elsewhere, finalize, verify: the full Red Team flow", async () => {
    fx = makeFixture();
    work = mkdtempSync(join(tmpdir(), "maglev-cli-"));
    expect((await run("verify", CARD, "--commit-signature", "off")).code).toBe(1);

    const prep = await run(
      "prepare",
      CARD,
      "--verdict",
      "cleared",
      "--reviewer",
      "AN-ALQ Red Team",
      "--findings-ref",
      "reports/demo.md",
      "--git-commit",
      "c".repeat(40),
      "--sig-alg",
      "ed25519",
      "--out-dir",
      work,
    );
    expect(prep.code).toBe(0);
    const payload = readdirSync(work).find((f) => f.endsWith(".payload")) as string;
    const unsigned = readdirSync(work).find((f) => f.endsWith(".unsigned.json")) as string;
    const sig = signFile(join(work, payload));

    const bad = await run(
      "finalize",
      join(work, unsigned),
      "--signature-file",
      join(work, unsigned),
    );
    expect(bad.code).toBe(1);
    expect(existsSync(join(fx.root, "clearance/records", CARD))).toBe(false);

    const done = await run("finalize", join(work, unsigned), "--signature-file", sig);
    expect(done.code).toBe(0);
    expect((await run("verify", CARD, "--commit-signature", "off")).code).toBe(0);
    expect((await run("verify", "--all", "--commit-signature", "off")).out).toContain("CLEARED");
    expect((await run("verify", "--all")).code).toBe(1); // commit signature required by default, no git here

    put(fx.root, DATA, '{"gain":3,"name":"demo"}');
    const grounded = await run("verify", CARD, "--commit-signature", "off");
    expect(grounded.code).toBe(1);
    expect(grounded.out).toContain("data_mismatch");
    expect((await run("fingerprint", CARD)).out).toContain("content_hash");
    expect((await run("closure", CARD)).out).toContain("covers every relative import");

    // Same payload cannot be finalized twice: records are append-only.
    expect((await run("finalize", join(work, unsigned), "--signature-file", sig)).code).toBe(1);
  });

  it("anchor plan, finalize and verify never broadcast; broadcast is not implemented", async () => {
    fx = makeFixture();
    work = mkdtempSync(join(tmpdir(), "maglev-cli-"));
    const { stamp } = await import("./helpers.js");
    stamp(fx);
    const plan = await run("anchor", "plan", "--out-dir", work);
    expect(plan.code).toBe(0);
    expect(plan.out).toContain("testnet");
    expect(plan.out).toContain("Nothing was broadcast");
    const payload = readdirSync(work).find((f) => f.endsWith(".payload")) as string;
    const draft = readdirSync(work).find((f) => f.endsWith(".draft.json")) as string;
    const sig = signFile(join(work, payload));
    expect(
      (
        await run(
          "anchor",
          "finalize",
          join(work, draft),
          "--signature-file",
          sig,
          "--sig-alg",
          "ed25519",
        )
      ).code,
    ).toBe(0);
    expect((await run("anchor", "verify")).code).toBe(0);
    expect((await run("anchor", "plan", "--out-dir", work)).out).toContain("nothing pending");
    const broadcast = await run("anchor", "broadcast");
    expect(broadcast.code).toBe(2);
    expect(broadcast.err).toContain("not implemented");
  });

  it("rejects bad input", async () => {
    fx = makeFixture();
    expect((await run("nonsense")).code).toBe(64);
    expect((await run()).code).toBe(0);
    expect((await run("verify")).code).toBe(1);
    expect((await run("prepare", CARD, "--verdict", "maybe", "--out-dir", "x")).code).toBe(1);
    expect((await run("anchor", "plan", "--network", "regtest", "--out-dir", "x")).code).toBe(1);
  });
});
