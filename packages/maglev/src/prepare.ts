// SPDX-License-Identifier: MIT
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { computeCardHashes } from "./fingerprint.js";
import { analyzeChain, loadRecords } from "./records.js";
import {
  RECORD_SCHEMA,
  manifestPathFor,
  parseRecord,
  recordPayload,
  computeRecordHash,
  type ClearanceRecord,
  type SigAlg,
  type UnsignedRecord,
  type Verdict,
} from "./schema.js";
import { loadSigners } from "./gate.js";

export interface PrepareArgs {
  root: string;
  cardId: string;
  verdict: Verdict;
  reviewer: string;
  findingsRef: string;
  reason?: string;
  gitCommit?: string;
  reviewedAt?: string;
  sigAlg?: SigAlg;
  signerKeyId?: string;
}

/**
 * Builds the unsigned next record for a card and the exact bytes Red Team must sign.
 * Touches no key. The record is not written anywhere until finalizeRecord attaches a signature.
 */
export function prepareRecord(args: PrepareArgs): {
  unsigned: UnsignedRecord;
  payload: Uint8Array;
} {
  const set = loadRecords(args.root, args.cardId);
  if (set.problems.length > 0) throw new Error(set.problems.join("; "));
  const chain = analyzeChain(set.records);
  if (chain.problems.length > 0) throw new Error(chain.problems.join("; "));
  const head = chain.head;

  let hashes;
  if ((args.verdict === "revoked" || args.verdict === "superseded") && head) {
    hashes = head; // these hashes describe what is being revoked, not the files as they are now
  } else {
    hashes = computeCardHashes(args.root, args.cardId).hashes;
  }
  if ((args.verdict === "revoked" || args.verdict === "superseded") && !head) {
    throw new Error("nothing to " + args.verdict);
  }

  const signers = loadSigners(args.root);
  const signerKeyId = args.signerKeyId ?? (signers.length === 1 ? signers[0]?.keyId : undefined);
  if (!signerKeyId)
    throw new Error("pass signerKeyId: the allowed_signers file does not name exactly one signer");

  let gitCommit = args.gitCommit;
  if (!gitCommit) {
    gitCommit = execFileSync("git", ["rev-parse", "HEAD"], {
      cwd: args.root,
      encoding: "utf8",
    }).trim();
  }
  const needsSupersede = args.verdict === "revoked" || args.verdict === "superseded";
  const unsigned: UnsignedRecord = {
    schema_version: RECORD_SCHEMA,
    record_id: randomUUID(),
    card_id: args.cardId,
    card_version: (head?.card_version ?? 0) + 1,
    emitter_data_hash: hashes.emitter_data_hash,
    waveform_code_hash: hashes.waveform_code_hash,
    metadata_hash: hashes.metadata_hash,
    content_hash: hashes.content_hash,
    manifest_path: manifestPathFor(args.cardId),
    git_commit: gitCommit,
    verdict: args.verdict,
    reviewer: args.reviewer,
    reviewed_at: args.reviewedAt ?? new Date().toISOString(),
    findings_ref: args.findingsRef,
    prev_record: head?.record_hash ?? null,
    supersedes: needsSupersede ? (head?.record_hash ?? null) : null,
    reason: args.reason ?? null,
    signer_key_id: signerKeyId,
    sig_alg: args.sigAlg ?? "ssh-ed25519",
  };
  return { unsigned, payload: recordPayload(unsigned) };
}

/** Adds the signature made elsewhere and the record_hash, then re-validates the whole record. */
export function finalizeRecord(unsigned: UnsignedRecord, signature: string): ClearanceRecord {
  return parseRecord({ ...unsigned, signature, record_hash: computeRecordHash(unsigned) });
}
