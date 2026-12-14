// SPDX-License-Identifier: MIT
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { computeCardHashes, CoveredFileError, describe } from "./fingerprint.js";
import { verifyRecordCommit, type CommitVerifier } from "./gitverify.js";
import { analyzeChain, loadRecords } from "./records.js";
import {
  ALLOWED_SIGNERS_PATH,
  cardIdSchema,
  manifestPathFor,
  recordPayload,
  type ClearanceRecord,
} from "./schema.js";
import { parseAllowedSigners, verifyPayloadSignature, type AllowedSigner } from "./signers.js";

export type GroundReason =
  | "no_clearance"
  | "schema_invalid"
  | "signature_invalid"
  | "unsigned_commit"
  | "not_cleared"
  | "fork"
  | "version_mismatch"
  | "data_mismatch"
  | "code_mismatch"
  | "metadata_mismatch"
  | "gate_error";

export interface GateVerdict {
  cardId: string;
  status: "cleared" | "grounded";
  reason?: GroundReason;
  detail: string;
  cardVersion?: number;
  recordId?: string;
  recordHash?: string;
  /** Every hash that differed, when more than one did. */
  mismatches?: GroundReason[];
}

export interface GateOptions {
  /** Repo root. Defaults to the workspace root this package lives in. */
  root?: string;
  /** The card_version the caller is about to show. Must equal the cleared record's version. */
  cardVersion?: number;
  /**
   * "require" (default): the commit that added each record must be SSH-signed by the pinned key.
   * "off": rely on the record signature alone. For runtimes without git history.
   */
  commitSignature?: "require" | "off";
  commitVerifier?: CommitVerifier;
}

export function findRepoRoot(start: string = import.meta.dirname): string {
  let dir = resolve(start);
  for (;;) {
    if (existsSync(join(dir, "pnpm-workspace.yaml"))) return dir;
    const parent = dirname(dir);
    if (parent === dir) throw new Error("repo root not found");
    dir = parent;
  }
}

export function loadSigners(root: string): AllowedSigner[] {
  return parseAllowedSigners(readFileSync(join(root, ALLOWED_SIGNERS_PATH), "utf8"));
}

/**
 * The launch gate. A card is cleared only when every check passes; any failure or error grounds it.
 * Never throws. Spec section 6 order: schema and signature, verdict and chain, card id and version,
 * signed commit, then the content hash recomputed from the files as they are now.
 */
export function checkClearance(cardId: string, options: GateOptions = {}): GateVerdict {
  const grounded = (
    reason: GroundReason,
    detail: string,
    extra: Partial<GateVerdict> = {},
  ): GateVerdict => ({
    cardId,
    status: "grounded",
    reason,
    detail,
    ...extra,
  });
  try {
    if (!cardIdSchema.safeParse(cardId).success) return grounded("gate_error", "invalid card id");
    const root = options.root ?? findRepoRoot();
    if (!existsSync(join(root, manifestPathFor(cardId)))) {
      return grounded("no_clearance", "no covered-file manifest for this card");
    }

    let signers: AllowedSigner[];
    try {
      signers = loadSigners(root);
    } catch (error) {
      return grounded("signature_invalid", "cannot load pinned signers: " + describe(error));
    }
    if (signers.length === 0) return grounded("signature_invalid", "no pinned Red Team signer");

    const set = loadRecords(root, cardId);
    if (set.problems.length > 0) return grounded("schema_invalid", set.problems.join("; "));
    if (set.records.length === 0)
      return grounded("no_clearance", "no clearance record for this card");

    for (const { record, path } of set.records) {
      const check = verifyPayloadSignature({
        payload: recordPayload(record),
        sigAlg: record.sig_alg,
        signature: record.signature,
        signerKeyId: record.signer_key_id,
        signers,
      });
      if (!check.ok) return grounded("signature_invalid", path + ": " + check.detail);
    }

    const chain = analyzeChain(set.records);
    if (chain.fork) return grounded("fork", chain.problems.join("; "));
    if (chain.problems.length > 0 || !chain.head)
      return grounded("schema_invalid", chain.problems.join("; "));
    const head: ClearanceRecord = chain.head;
    const who = {
      cardVersion: head.card_version,
      recordId: head.record_id,
      recordHash: head.record_hash,
    };

    if (head.verdict !== "cleared") {
      return grounded(
        "not_cleared",
        "latest record is " + head.verdict + ": " + (head.reason ?? ""),
        who,
      );
    }
    if (chain.superseded.has(head.record_hash)) {
      return grounded("not_cleared", "the latest record was superseded", who);
    }
    if (options.cardVersion !== undefined && options.cardVersion !== head.card_version) {
      return grounded(
        "version_mismatch",
        "cleared version is " +
          String(head.card_version) +
          ", asked for " +
          String(options.cardVersion),
        who,
      );
    }

    if ((options.commitSignature ?? "require") === "require") {
      const verifier = options.commitVerifier ?? verifyRecordCommit;
      for (const { path } of set.records) {
        const check = verifier(root, path);
        if (!check.ok) return grounded("unsigned_commit", path + ": " + check.detail, who);
      }
    }

    let current;
    try {
      current = computeCardHashes(root, cardId);
    } catch (error) {
      if (error instanceof CoveredFileError) {
        const reason: GroundReason =
          error.part === "data"
            ? "data_mismatch"
            : error.part === "code"
              ? "code_mismatch"
              : "schema_invalid";
        return grounded(reason, error.message, who);
      }
      throw error;
    }
    const mismatches: GroundReason[] = [];
    if (current.hashes.emitter_data_hash !== head.emitter_data_hash)
      mismatches.push("data_mismatch");
    if (current.hashes.waveform_code_hash !== head.waveform_code_hash)
      mismatches.push("code_mismatch");
    if (current.hashes.metadata_hash !== head.metadata_hash) mismatches.push("metadata_mismatch");
    if (mismatches.length === 0 && current.hashes.content_hash !== head.content_hash)
      mismatches.push("data_mismatch");
    const first = mismatches[0];
    if (first) {
      return grounded(
        first,
        "current files differ from what Red Team cleared (" + mismatches.join(", ") + ")",
        {
          ...who,
          mismatches,
        },
      );
    }
    return { cardId, status: "cleared", detail: "cleared by " + head.reviewer, ...who };
  } catch (error) {
    return grounded("gate_error", describe(error));
  }
}

export class CardGroundedError extends Error {
  constructor(readonly verdict: GateVerdict) {
    super(
      "card " +
        verdict.cardId +
        " is grounded (" +
        (verdict.reason ?? "unknown") +
        "): " +
        verdict.detail,
    );
    this.name = "CardGroundedError";
  }
}

/** Throws CardGroundedError unless the card is cleared. */
export function assertLaunchable(cardId: string, options: GateOptions = {}): GateVerdict {
  const verdict = checkClearance(cardId, options);
  if (verdict.status !== "cleared") throw new CardGroundedError(verdict);
  return verdict;
}

/** Runs launch only for a cleared card. A grounded card never reaches the callback. */
export function launchCard<T>(
  cardId: string,
  launch: (verdict: GateVerdict) => T,
  options: GateOptions = {},
): T {
  return launch(assertLaunchable(cardId, options));
}
