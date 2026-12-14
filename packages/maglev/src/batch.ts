// SPDX-License-Identifier: MIT
import { existsSync, linkSync, mkdirSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  compareBytes,
  concatBytes,
  fromHex,
  parseStrictJson,
  sha256,
  tagBytes,
  toHex,
  utf8,
} from "./canonical.js";
import { describe, readInsideRoot } from "./fingerprint.js";
import { buildTree, orderLeaves, verifyProof } from "./merkle.js";
import { analyzeChain, canonicalPretty, loadRecords } from "./records.js";
import {
  BATCHES_DIR,
  DEFAULT_ANCHOR_NETWORK,
  RECORDS_DIR,
  TAGS,
  batchPathFor,
  batchPayload,
  batchSchema,
  parseRecord,
  recordPayload,
  type AnchorNetwork,
  type BatchHeader,
  type ClearanceBatch,
  type ClearanceRecord,
  type CommitmentMode,
  type SigAlg,
} from "./schema.js";
import { verifyPayloadSignature, type AllowedSigner } from "./signers.js";

export const PAYLOAD_MAGIC = "ANAQ";
export const PAYLOAD_VERSION = 1;
export const MAX_OP_RETURN_BYTES = 80;

/** magic (4) ‖ version (1) ‖ batch_seq (4, big endian) ‖ commitment. Never more than 80 bytes. */
export function buildPayload(batchSeq: number, commitment: Uint8Array): Uint8Array {
  const seq = new Uint8Array(4);
  new DataView(seq.buffer).setUint32(0, batchSeq);
  const payload = concatBytes(
    utf8(PAYLOAD_MAGIC),
    new Uint8Array([PAYLOAD_VERSION]),
    seq,
    commitment,
  );
  if (payload.length > MAX_OP_RETURN_BYTES)
    throw new Error("payload exceeds the 80-byte OP_RETURN limit");
  return payload;
}

function commitmentFor(
  mode: CommitmentMode,
  orderedHashes: readonly string[],
  root: string,
): Uint8Array {
  return mode === "merkle-root" ? fromHex(root) : concatBytes(...orderedHashes.map(fromHex));
}

function concatRoot(orderedHashes: readonly string[]): string {
  return toHex(sha256(tagBytes(TAGS.batchConcat), concatBytes(...orderedHashes.map(fromHex))));
}

export type BatchDraft = Omit<ClearanceBatch, "signer_key_id" | "sig_alg" | "signature">;

/** Every clearance record in the repo, signature-checked. Throws if any record is invalid. */
export function loadAllRecords(root: string, signers: readonly AllowedSigner[]): ClearanceRecord[] {
  const dir = join(root, RECORDS_DIR);
  if (!existsSync(dir)) return [];
  const out: ClearanceRecord[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory())
      throw new Error("unexpected entry in clearance/records: " + entry.name);
    const set = loadRecords(root, entry.name);
    if (set.problems.length > 0) throw new Error(set.problems.join("; "));
    const chain = analyzeChain(set.records);
    if (chain.problems.length > 0) throw new Error(entry.name + ": " + chain.problems.join("; "));
    for (const { record, path } of set.records) {
      const check = verifyPayloadSignature({
        payload: recordPayload(record),
        sigAlg: record.sig_alg,
        signature: record.signature,
        signerKeyId: record.signer_key_id,
        signers,
      });
      if (!check.ok) throw new Error(path + ": " + check.detail);
      out.push(record);
    }
  }
  return out;
}

export function loadBatches(root: string): ClearanceBatch[] {
  const dir = join(root, BATCHES_DIR);
  if (!existsSync(dir)) return [];
  const out: ClearanceBatch[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = BATCHES_DIR + "/" + entry.name;
    if (!entry.isFile() || !/^\d{6}\.json$/.test(entry.name))
      throw new Error("unexpected entry " + path);
    const text = new TextDecoder("utf-8", { fatal: true }).decode(readInsideRoot(root, path));
    const batch = batchSchema.parse(parseStrictJson(text));
    if (batchPathFor(batch.header.batch_seq) !== path)
      throw new Error(path + ": file name does not match batch_seq");
    out.push(batch);
  }
  return out.sort((a, b) => a.header.batch_seq - b.header.batch_seq);
}

export interface PlanOptions {
  mode?: CommitmentMode;
  network?: AnchorNetwork;
  createdAt?: string;
}

/**
 * Plans the next batch from clearance records not yet in any earlier batch.
 * Returns null when nothing is pending. Pure planning: no signing, no network.
 */
export function planBatch(
  root: string,
  signers: readonly AllowedSigner[],
  options: PlanOptions = {},
): BatchDraft | null {
  const mode = options.mode ?? "merkle-root";
  const network = options.network ?? DEFAULT_ANCHOR_NETWORK;
  const all = loadAllRecords(root, signers);
  const batches = loadBatches(root);
  const anchored = new Set(batches.flatMap((batch) => batch.leaves));
  const pending = all.filter((record) => !anchored.has(record.record_hash));
  if (pending.length === 0) return null;
  const last = batches.at(-1);
  const seq = (last?.header.batch_seq ?? 0) + 1;
  const ordered =
    mode === "merkle-root"
      ? orderLeaves(pending.map((record) => record.record_hash))
      : [...pending.map((record) => record.record_hash)].sort((a, b) =>
          compareBytes(fromHex(a), fromHex(b)),
        );
  if (mode === "concatenated-hashes" && ordered.length > 2) {
    throw new Error(
      "concatenated-hashes fits at most 2 hashes in an 80-byte OP_RETURN; use merkle-root",
    );
  }
  const tree =
    mode === "merkle-root" ? buildTree(ordered) : { root: concatRoot(ordered), proofs: [] };
  const header: BatchHeader = {
    batch_seq: seq,
    prev_batch_root: last?.header.batch_root ?? null,
    commitment_mode: mode,
    batch_root: tree.root,
    leaf_count: ordered.length,
    created_at: options.createdAt ?? new Date().toISOString(),
    chain: "bitcoin",
    network,
  };
  const byHash = new Map(pending.map((record) => [record.record_hash, record]));
  const records = ordered.map((hash) => byHash.get(hash) as ClearanceRecord);
  const payload = buildPayload(seq, commitmentFor(mode, ordered, tree.root));
  return {
    schema_version: "an-alq-clearance-batch/1",
    header,
    leaves: ordered,
    proofs: tree.proofs.map((path, index) => ({ leaf_index: index, path })),
    records,
    payload_hex: toHex(payload),
    anchor: { status: "planned", txid: null, block_height: null },
  };
}

export function batchSigningPayload(draft: BatchDraft): Uint8Array {
  return batchPayload(draft.header);
}

/** Attaches a signature made elsewhere. Does not verify it: call verifyBatch for that. */
export function finalizeBatch(
  draft: BatchDraft,
  signature: { signerKeyId: string; sigAlg: SigAlg; signature: string },
): ClearanceBatch {
  return batchSchema.parse({
    ...draft,
    signer_key_id: signature.signerKeyId,
    sig_alg: signature.sigAlg,
    signature: signature.signature,
  });
}

export interface BatchCheck {
  ok: boolean;
  problems: string[];
}

/** Recomputes everything a signed batch claims. Any problem means the batch cannot be trusted. */
export function verifyBatch(
  batch: ClearanceBatch,
  signers: readonly AllowedSigner[],
  previous: ClearanceBatch | null,
): BatchCheck {
  const problems: string[] = [];
  try {
    const header = batch.header;
    const sig = verifyPayloadSignature({
      payload: batchPayload(header),
      sigAlg: batch.sig_alg,
      signature: batch.signature,
      signerKeyId: batch.signer_key_id,
      signers,
    });
    if (!sig.ok) problems.push("batch signature: " + sig.detail);

    const recordHashes: string[] = [];
    for (const raw of batch.records) {
      const record = parseRecord(raw);
      const check = verifyPayloadSignature({
        payload: recordPayload(record),
        sigAlg: record.sig_alg,
        signature: record.signature,
        signerKeyId: record.signer_key_id,
        signers,
      });
      if (!check.ok) problems.push("record " + record.record_id + ": " + check.detail);
      recordHashes.push(record.record_hash);
    }

    const merkle = header.commitment_mode === "merkle-root";
    const expectedOrder = merkle
      ? orderLeaves(recordHashes)
      : [...recordHashes].sort((a, b) => compareBytes(fromHex(a), fromHex(b)));
    if (new Set(recordHashes).size !== recordHashes.length) problems.push("duplicate leaf");
    if (expectedOrder.join() !== batch.leaves.join())
      problems.push("leaves do not match the embedded records in canonical order");
    if (header.leaf_count !== batch.leaves.length)
      problems.push("leaf_count does not match leaves");

    let root: string;
    if (merkle) {
      const tree = buildTree(batch.leaves);
      root = tree.root;
      if (batch.proofs.length !== batch.leaves.length)
        problems.push("one inclusion proof per leaf is required");
      batch.proofs.forEach((proof, index) => {
        const leaf = batch.leaves[index];
        if (
          proof.leaf_index !== index ||
          leaf === undefined ||
          !verifyProof(leaf, proof.path, header.batch_root)
        ) {
          problems.push("inclusion proof " + String(index) + " does not verify");
        }
      });
    } else {
      if (batch.leaves.length > 2) problems.push("concatenated-hashes holds at most 2 hashes");
      if (batch.proofs.length !== 0) problems.push("concatenated-hashes carries no proofs");
      root = concatRoot(batch.leaves);
    }
    if (root !== header.batch_root) problems.push("batch_root does not recompute from the leaves");

    const payload = toHex(
      buildPayload(header.batch_seq, commitmentFor(header.commitment_mode, batch.leaves, root)),
    );
    if (payload !== batch.payload_hex) problems.push("payload_hex does not match the batch");

    if (header.batch_seq === 1) {
      if (header.prev_batch_root !== null)
        problems.push("first batch must have prev_batch_root null");
    } else if (!previous || previous.header.batch_seq !== header.batch_seq - 1) {
      problems.push("previous batch is missing");
    } else if (header.prev_batch_root !== previous.header.batch_root) {
      problems.push("prev_batch_root does not match the previous batch");
    }

    const { status, txid, block_height: height } = batch.anchor;
    if (status === "planned" && (txid !== null || height !== null))
      problems.push("planned batch must have no txid");
    if (status !== "planned" && txid === null) problems.push(status + " batch needs a txid");
    if (status === "confirmed" && height === null)
      problems.push("confirmed batch needs a block height");
  } catch (error) {
    problems.push(describe(error));
  }
  return { ok: problems.length === 0, problems };
}

/** Verifies every batch in the repo in order: sequence, chain, signatures, no record anchored twice. */
export function verifyBatchChain(root: string, signers: readonly AllowedSigner[]): BatchCheck {
  const problems: string[] = [];
  try {
    const batches = loadBatches(root);
    const seen = new Set<string>();
    batches.forEach((batch, index) => {
      if (batch.header.batch_seq !== index + 1)
        problems.push("batch_seq must run 1, 2, 3 with no gaps");
      const result = verifyBatch(batch, signers, index > 0 ? (batches[index - 1] ?? null) : null);
      problems.push(
        ...result.problems.map((p) => "batch " + String(batch.header.batch_seq) + ": " + p),
      );
      for (const leaf of batch.leaves) {
        if (seen.has(leaf)) problems.push("record " + leaf + " is anchored twice");
        seen.add(leaf);
      }
    });
  } catch (error) {
    problems.push(describe(error));
  }
  return { ok: problems.length === 0, problems };
}

export function writeBatchFile(root: string, batch: ClearanceBatch): string {
  const rel = batchPathFor(batch.header.batch_seq);
  const full = join(root, rel);
  mkdirSync(dirname(full), { recursive: true });
  const temp = full + ".tmp";
  writeFileSync(temp, canonicalPretty(batch), { flag: "wx" });
  try {
    linkSync(temp, full);
  } finally {
    unlinkSync(temp);
  }
  return rel;
}
