// SPDX-License-Identifier: MIT
import { z } from "zod/v3";
import { canonicalJson, concatBytes, sha256, tagBytes, toHex, utf8 } from "./canonical.js";

/**
 * Record schemas for the maglev trust gate: card manifest, clearance record and anchor batch.
 * This is the one module that defines the on-disk formats.
 *
 * PROVISIONAL. Based on Red Team's recommended spec (2026-12-14). Geno has not approved the
 * final format. Five calls are open: signature type, key custody, which metadata counts,
 * where the outside-Git preimage copy lives, and lockfile coverage. See docs/MAGLEV.md.
 * Where the spec was silent, this module made a choice. Each is marked "SPEC GAP".
 */

export const SCHEMA_STATUS = "PROVISIONAL" as const;
export const MANIFEST_SCHEMA = "an-alq-clearance-manifest/1" as const;
export const RECORD_SCHEMA = "an-alq-clearance/1" as const;
export const BATCH_SCHEMA = "an-alq-clearance-batch/1" as const;

export const CLEARANCE_DIR = "clearance";
export const MANIFESTS_DIR = "clearance/manifests";
export const RECORDS_DIR = "clearance/records";
export const BATCHES_DIR = "clearance/batches";
export const ALLOWED_SIGNERS_PATH = "clearance/allowed_signers";

/** Domain-separation tags. Each is ASCII text followed by one 0x00 byte when hashed. */
export const TAGS = {
  emitterData: "an-alq/emitter-data/v1",
  waveformFile: "an-alq/waveform-file/v1",
  waveformCode: "an-alq/waveform-code/v1",
  cardMeta: "an-alq/card-meta/v1",
  content: "an-alq/content/v1",
  record: "an-alq/record/v1",
  merkleLeaf: "an-alq/merkle-leaf/v1",
  merkleNode: "an-alq/merkle-node/v1",
  /** SPEC GAP: the spec has no tag for the signed batch header. Added here. */
  batchHeader: "an-alq/batch-header/v1",
  /** SPEC GAP: the spec has no tag for a concatenated-hash batch root. Added here. */
  batchConcat: "an-alq/batch-concat/v1",
} as const;

const SAFE_PATH = /^[A-Za-z0-9._@+/-]+$/;

export function isSafeRelativePath(path: string): boolean {
  if (path.length === 0 || path.length > 512 || !SAFE_PATH.test(path)) return false;
  return path.split("/").every((part) => part !== "" && part !== "." && part !== "..");
}

const hex64 = z.string().regex(/^[0-9a-f]{64}$/, "expected 64 lowercase hex characters");
export const cardIdSchema = z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/, "invalid card id");
const relPath = z.string().refine(isSafeRelativePath, "unsafe repo-relative path");
const rfc3339Utc = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,9})?Z$/, "expected RFC 3339 UTC")
  .refine((value) => !Number.isNaN(Date.parse(value)), "not a real date");
const base64 = z
  .string()
  .min(1)
  .max(8192)
  .regex(/^[A-Za-z0-9+/]+={0,2}$/, "expected base64");

export const SIG_ALGS = ["ed25519", "ssh-ed25519"] as const;
export type SigAlg = (typeof SIG_ALGS)[number];
export const VERDICTS = ["cleared", "blocked", "revoked", "superseded"] as const;
export type Verdict = (typeof VERDICTS)[number];

function bytewise(a: string, b: string): number {
  const x = utf8(a);
  const y = utf8(b);
  const length = Math.min(x.length, y.length);
  for (let i = 0; i < length; i++) {
    if (x[i] !== y[i]) return (x[i] ?? 0) < (y[i] ?? 0) ? -1 : 1;
  }
  return x.length - y.length;
}

// ---- covered-file manifest ----

export const manifestSchema = z
  .object({
    schema_version: z.literal(MANIFEST_SCHEMA),
    card_id: cardIdSchema,
    emitter_data_paths: z.array(relPath).min(1),
    waveform_paths: z.array(relPath).min(1),
    /**
     * Review-relevant metadata (title, labels, answer key, disclaimer, source citations).
     * SPEC GAP: the spec says EW Content Manager proposes the exact list and Geno approves it.
     * Until then this is a free-form object held inline in the manifest. It is hashed whole.
     */
    metadata: z.record(z.string(), z.unknown()),
  })
  .strict();
export type CardManifest = z.infer<typeof manifestSchema>;

export function parseManifest(value: unknown): CardManifest {
  const manifest = manifestSchema.parse(value);
  for (const list of [manifest.emitter_data_paths, manifest.waveform_paths]) {
    for (let i = 1; i < list.length; i++) {
      const previous = list[i - 1] ?? "";
      const current = list[i] ?? "";
      if (bytewise(previous, current) >= 0)
        throw new Error("manifest paths must be sorted and unique");
    }
  }
  const all = [...manifest.emitter_data_paths, ...manifest.waveform_paths];
  if (new Set(all).size !== all.length) throw new Error("a path is listed twice in the manifest");
  return manifest;
}

export function manifestPathFor(cardId: string): string {
  return MANIFESTS_DIR + "/" + cardId + ".json";
}

// ---- clearance record ----

export const recordSchema = z
  .object({
    schema_version: z.literal(RECORD_SCHEMA),
    record_id: z
      .string()
      .regex(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
        "expected a UUIDv4",
      ),
    card_id: cardIdSchema,
    card_version: z.number().int().min(1).max(999_999),
    emitter_data_hash: hex64,
    waveform_code_hash: hex64,
    metadata_hash: hex64,
    content_hash: hex64,
    manifest_path: relPath,
    git_commit: z.string().regex(/^[0-9a-f]{40}$/, "expected a 40-hex commit SHA"),
    verdict: z.enum(VERDICTS),
    reviewer: z.string().min(1).max(100),
    reviewed_at: rfc3339Utc,
    findings_ref: z.string().min(1).max(500),
    prev_record: hex64.nullable(),
    supersedes: hex64.nullable(),
    reason: z.string().min(1).max(1000).nullable(),
    signer_key_id: hex64,
    sig_alg: z.enum(SIG_ALGS),
    signature: base64,
    record_hash: hex64,
  })
  .strict();
export type ClearanceRecord = z.infer<typeof recordSchema>;
export type UnsignedRecord = Omit<ClearanceRecord, "signature" | "record_hash">;

/** Signed payload and record_hash preimage: tag ‖ canonical JSON without signature and record_hash. */
export function recordPayload(record: UnsignedRecord | ClearanceRecord): Uint8Array {
  const rest: Record<string, unknown> = { ...record };
  delete rest["signature"];
  delete rest["record_hash"];
  return concatBytes(tagBytes(TAGS.record), utf8(canonicalJson(rest)));
}

export function computeRecordHash(record: UnsignedRecord | ClearanceRecord): string {
  return toHex(sha256(recordPayload(record)));
}

export function recordFileName(record: { card_version: number; record_id: string }): string {
  return String(record.card_version) + "-" + record.record_id + ".json";
}

export function recordPathFor(record: {
  card_id: string;
  card_version: number;
  record_id: string;
}): string {
  return RECORDS_DIR + "/" + record.card_id + "/" + recordFileName(record);
}

/** Shape plus the rules the shape cannot express. Does not check the signature. */
export function parseRecord(value: unknown): ClearanceRecord {
  const record = recordSchema.parse(value);
  if (record.verdict !== "cleared" && record.reason === null) {
    throw new Error("reason is required for blocked, revoked and superseded records");
  }
  if (record.verdict === "revoked" && record.supersedes === null) {
    throw new Error("a revoked record must set supersedes");
  }
  if (record.card_version === 1 && record.prev_record !== null) {
    throw new Error("the first record of a card must have prev_record null");
  }
  if (record.card_version > 1 && record.prev_record === null) {
    throw new Error("a later record must set prev_record");
  }
  if (record.manifest_path !== manifestPathFor(record.card_id)) {
    throw new Error("manifest_path is not the card's manifest");
  }
  if (record.record_hash !== computeRecordHash(record)) {
    throw new Error("record_hash does not match the record");
  }
  return record;
}

// ---- anchor batch (v1.1, planning only) ----

export const ANCHOR_CHAINS = ["bitcoin"] as const; // a later chain (for example Solana) is added here
export const ANCHOR_NETWORKS = ["testnet", "mainnet"] as const;
export const DEFAULT_ANCHOR_NETWORK = "testnet" as const;
export const COMMITMENT_MODES = ["merkle-root", "concatenated-hashes"] as const;
export const ANCHOR_STATUSES = ["planned", "broadcast", "confirmed"] as const;
export type AnchorNetwork = (typeof ANCHOR_NETWORKS)[number];
export type CommitmentMode = (typeof COMMITMENT_MODES)[number];

const batchHeaderSchema = z
  .object({
    batch_seq: z.number().int().min(1),
    prev_batch_root: hex64.nullable(),
    commitment_mode: z.enum(COMMITMENT_MODES),
    /** Merkle root, or for concatenated-hashes the tagged hash of the concatenation. */
    batch_root: hex64,
    leaf_count: z.number().int().min(1),
    created_at: rfc3339Utc,
    chain: z.enum(ANCHOR_CHAINS),
    network: z.enum(ANCHOR_NETWORKS),
  })
  .strict();
export type BatchHeader = z.infer<typeof batchHeaderSchema>;

export const batchSchema = z
  .object({
    schema_version: z.literal(BATCH_SCHEMA),
    header: batchHeaderSchema,
    signer_key_id: hex64,
    sig_alg: z.enum(SIG_ALGS),
    /** Over tag_batch_header ‖ canonical JSON of header. */
    signature: base64,
    /** Record hashes in leaf order (sorted by leaf bytes). The preimage list. */
    leaves: z.array(hex64).min(1),
    /** Merkle inclusion proofs, same order as leaves. Empty for concatenated-hashes. */
    proofs: z.array(
      z
        .object({
          leaf_index: z.number().int().min(0),
          path: z.array(z.object({ position: z.enum(["left", "right"]), hash: hex64 }).strict()),
        })
        .strict(),
    ),
    /** The full signed clearance records the leaves commit to. */
    records: z.array(recordSchema).min(1),
    /** Planned OP_RETURN payload: hashes plus a fixed tag, never card data. At most 80 bytes. */
    payload_hex: z.string().regex(/^(?:[0-9a-f]{2}){1,80}$/),
    anchor: z
      .object({
        status: z.enum(ANCHOR_STATUSES),
        /** null until a real broadcast exists. Nothing in this repo broadcasts. */
        txid: hex64.nullable(),
        block_height: z.number().int().min(0).nullable(),
      })
      .strict(),
  })
  .strict();
export type ClearanceBatch = z.infer<typeof batchSchema>;

export function batchPayload(header: BatchHeader): Uint8Array {
  return concatBytes(tagBytes(TAGS.batchHeader), utf8(canonicalJson(header)));
}

export function batchPathFor(seq: number): string {
  return BATCHES_DIR + "/" + String(seq).padStart(6, "0") + ".json";
}
