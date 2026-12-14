// SPDX-License-Identifier: MIT
import { generateKeyPairSync } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  BitcoinAnchorBackend,
  NotImplementedError,
  buildTree,
  checkClearance,
  createAnchorBackend,
  finalizeBatch,
  leafHash,
  loadBatches,
  nodeHash,
  orderLeaves,
  parseAllowedSigners,
  planBatch,
  signEd25519,
  verifyBatch,
  verifyBatchChain,
  verifyProof,
  writeBatchFile,
  keyIdOf,
  toHex,
  type AllowedSigner,
} from "../src/index.js";
import { batchSigningPayload } from "../src/batch.js";
import { CARD, DATA, OFF, makeFixture, manifestFor, put, stamp, type Fixture } from "./helpers.js";

let fx: Fixture;
afterEach(() => fx?.cleanup());

const signers = (): AllowedSigner[] =>
  parseAllowedSigners(readFileSync(join(fx.root, "clearance/allowed_signers"), "utf8"));

function anchorNow(options: Parameters<typeof planBatch>[2] = {}) {
  const draft = planBatch(fx.root, signers(), options);
  if (!draft) return null;
  const batch = finalizeBatch(draft, {
    signerKeyId: fx.keyId,
    sigAlg: "ed25519",
    signature: signEd25519(batchSigningPayload(draft), fx.privateKey),
  });
  writeBatchFile(fx.root, batch);
  return batch;
}

function secondCard(): void {
  put(
    fx.root,
    "clearance/manifests/card-two.json",
    JSON.stringify(manifestFor({ card_id: "card-two" })),
  );
  stamp(fx, { cardId: "card-two" });
}

describe("merkle tree", () => {
  const h = (n: number): string => toHex(new Uint8Array(32).fill(n));

  it("two leaves: root is the tagged node hash of the tagged leaf hashes", () => {
    const [a, b] = orderLeaves([h(1), h(2)]) as [string, string];
    const tree = buildTree([a, b]);
    expect(tree.root).toBe(toHex(nodeHash(leafHash(a), leafHash(b))));
  });

  it("every leaf of an odd-sized tree proves, and the odd node is promoted, not duplicated", () => {
    const leaves = orderLeaves([h(1), h(2), h(3)]);
    const tree = buildTree(leaves);
    leaves.forEach((leaf, i) =>
      expect(verifyProof(leaf, tree.proofs[i] ?? [], tree.root)).toBe(true),
    );
    const duplicated = buildTree([...leaves, leaves[2] as string]);
    expect(duplicated.root).not.toBe(tree.root);
    expect(verifyProof(h(9), tree.proofs[0] ?? [], tree.root)).toBe(false);
  });

  it("rejects duplicate leaves and empty batches, and is order independent", () => {
    expect(() => orderLeaves([h(1), h(1)])).toThrow(/duplicate/);
    expect(() => buildTree([])).toThrow();
    expect(buildTree(orderLeaves([h(1), h(2), h(3)])).root).toBe(
      buildTree(orderLeaves([h(3), h(1), h(2)])).root,
    );
  });

  it("a leaf and a node can never be confused (domain separation)", () => {
    const [a, b] = orderLeaves([h(1), h(2)]) as [string, string];
    expect(toHex(leafHash(a))).not.toBe(toHex(nodeHash(leafHash(a), leafHash(b))));
  });
});

describe("batch planning and the signed batch record", () => {
  it("plans a testnet Merkle batch of hashes only, 32-byte root, within 80 bytes", () => {
    fx = makeFixture();
    stamp(fx);
    secondCard();
    const draft = planBatch(fx.root, signers());
    expect(draft).not.toBeNull();
    expect(draft?.header).toMatchObject({
      network: "testnet",
      chain: "bitcoin",
      commitment_mode: "merkle-root",
      batch_seq: 1,
      prev_batch_root: null,
      leaf_count: 2,
    });
    expect(draft?.anchor).toEqual({ status: "planned", txid: null, block_height: null });
    const payload = draft?.payload_hex ?? "";
    expect(payload.length / 2).toBe(4 + 1 + 4 + 32);
    expect(payload.startsWith("414e415101")).toBe(true);
    expect(payload.endsWith(draft?.header.batch_root ?? "x")).toBe(true);
    // Only hashes leave the repo: the payload contains no card text.
    expect(Buffer.from(payload, "hex").toString("latin1")).not.toContain("Demo");
  });

  it("signs, verifies, stores and chains batches; every record gets a working proof", () => {
    fx = makeFixture();
    stamp(fx);
    secondCard();
    const first = anchorNow();
    expect(first).not.toBeNull();
    expect(verifyBatchChain(fx.root, signers())).toEqual({ ok: true, problems: [] });
    expect(planBatch(fx.root, signers())).toBeNull();
    put(fx.root, DATA, '{"gain":5,"name":"demo"}');
    stamp(fx);
    const second = anchorNow();
    expect(second?.header).toMatchObject({
      batch_seq: 2,
      prev_batch_root: first?.header.batch_root,
      leaf_count: 1,
    });
    expect(loadBatches(fx.root)).toHaveLength(2);
    expect(verifyBatchChain(fx.root, signers()).ok).toBe(true);
  });

  it("fingerprint drift after anchoring still grounds the card", () => {
    fx = makeFixture();
    stamp(fx);
    anchorNow();
    expect(checkClearance(CARD, { root: fx.root, ...OFF }).status).toBe("cleared");
    put(fx.root, DATA, '{"gain":9,"name":"demo"}');
    expect(checkClearance(CARD, { root: fx.root, ...OFF })).toMatchObject({
      status: "grounded",
      reason: "data_mismatch",
    });
  });

  it("rejects a batch that is unsigned, signed by a stranger, or altered", () => {
    fx = makeFixture();
    stamp(fx);
    secondCard();
    const draft = planBatch(fx.root, signers());
    if (!draft) throw new Error("expected a draft");
    const stranger = generateKeyPairSync("ed25519");
    const forged = finalizeBatch(draft, {
      signerKeyId: keyIdOf(stranger.publicKey),
      sigAlg: "ed25519",
      signature: signEd25519(batchSigningPayload(draft), stranger.privateKey),
    });
    expect(verifyBatch(forged, signers(), null).ok).toBe(false);
    const claimsRealKey = finalizeBatch(draft, {
      signerKeyId: fx.keyId,
      sigAlg: "ed25519",
      signature: signEd25519(batchSigningPayload(draft), stranger.privateKey),
    });
    expect(verifyBatch(claimsRealKey, signers(), null).problems.join()).toMatch(/signature/);
    const good = finalizeBatch(draft, {
      signerKeyId: fx.keyId,
      sigAlg: "ed25519",
      signature: signEd25519(batchSigningPayload(draft), fx.privateKey),
    });
    expect(verifyBatch(good, signers(), null).ok).toBe(true);
    const swapped = { ...good, leaves: [...good.leaves].reverse() };
    expect(verifyBatch(swapped, signers(), null).ok).toBe(false);
    const wrongPayload = { ...good, payload_hex: "00".repeat(41) };
    expect(verifyBatch(wrongPayload, signers(), null).ok).toBe(false);
    const gap = { ...good, header: { ...good.header, batch_seq: 2 } };
    expect(verifyBatch(gap, signers(), null).ok).toBe(false);
  });

  it("a later batch cannot rewrite which batch an earlier record belongs to", () => {
    fx = makeFixture();
    stamp(fx);
    const first = anchorNow();
    put(fx.root, DATA, '{"gain":6,"name":"demo"}');
    stamp(fx);
    const second = anchorNow();
    const tampered = {
      ...(second as NonNullable<typeof second>),
      header: { ...(second as NonNullable<typeof second>).header, prev_batch_root: "0".repeat(64) },
    };
    expect(verifyBatch(tampered, signers(), first).ok).toBe(false);
  });

  it("a txid needs a broadcast status, and a planned batch has none", () => {
    fx = makeFixture();
    stamp(fx);
    const batch = anchorNow();
    const bad = {
      ...(batch as NonNullable<typeof batch>),
      anchor: { status: "planned" as const, txid: "a".repeat(64), block_height: null },
    };
    expect(verifyBatch(bad, signers(), null).ok).toBe(false);
    const confirmedNoHeight = {
      ...(batch as NonNullable<typeof batch>),
      anchor: { status: "confirmed" as const, txid: "a".repeat(64), block_height: null },
    };
    expect(verifyBatch(confirmedNoHeight, signers(), null).ok).toBe(false);
  });

  it("concatenated-hashes mode fits two hashes and refuses three", () => {
    fx = makeFixture();
    stamp(fx);
    secondCard();
    const draft = planBatch(fx.root, signers(), { mode: "concatenated-hashes" });
    expect(draft?.payload_hex.length).toBe((9 + 64) * 2);
    expect(draft?.proofs).toEqual([]);
    const batch = anchorNow({ mode: "concatenated-hashes" });
    expect(batch && verifyBatch(batch, signers(), null).ok).toBe(true);
    put(
      fx.root,
      "clearance/manifests/card-three.json",
      JSON.stringify(manifestFor({ card_id: "card-three" })),
    );
    stamp(fx, { cardId: "card-three" });
    put(fx.root, DATA, '{"gain":7,"name":"demo"}');
    stamp(fx);
    put(fx.root, DATA, '{"gain":8,"name":"demo"}');
    stamp(fx);
    expect(() => planBatch(fx.root, signers(), { mode: "concatenated-hashes" })).toThrow(
      /at most 2/,
    );
  });

  it("an invalid record anywhere blocks planning", () => {
    fx = makeFixture();
    stamp(fx);
    const attacker = generateKeyPairSync("ed25519");
    stamp(fx, { verdict: "blocked", reason: "x", key: attacker.privateKey });
    expect(() => planBatch(fx.root, signers())).toThrow();
  });

  it("mainnet only when asked for", () => {
    fx = makeFixture();
    stamp(fx);
    expect(planBatch(fx.root, signers(), { network: "mainnet" })?.header.network).toBe("mainnet");
    expect(planBatch(fx.root, signers())?.header.network).toBe("testnet");
  });
});

describe("anchor backend stub", () => {
  it("plans a payload and refuses to broadcast", async () => {
    const backend = createAnchorBackend();
    expect(backend).toBeInstanceOf(BitcoinAnchorBackend);
    expect(backend.network).toBe("testnet");
    expect(backend.plan({ payload_hex: "00ff" })).toMatchObject({
      byteLength: 2,
      chain: "bitcoin",
    });
    await expect(backend.broadcast({ payload_hex: "00" })).rejects.toBeInstanceOf(
      NotImplementedError,
    );
    expect(() => createAnchorBackend("solana")).toThrow(NotImplementedError);
  });
});
