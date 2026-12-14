// SPDX-License-Identifier: MIT
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { createAnchorBackend, NotImplementedError } from "./anchor.js";
import {
  batchSigningPayload,
  finalizeBatch,
  loadBatches,
  planBatch,
  verifyBatch,
  verifyBatchChain,
  writeBatchFile,
  type BatchDraft,
} from "./batch.js";
import { parseStrictJson } from "./canonical.js";
import { undeclaredDependencies } from "./closure.js";
import { computeCardHashes, describe } from "./fingerprint.js";
import { checkClearance, findRepoRoot, loadSigners } from "./gate.js";
import { finalizeRecord, prepareRecord } from "./prepare.js";
import { canonicalPretty, writeRecordFile } from "./records.js";
import {
  ANCHOR_NETWORKS,
  COMMITMENT_MODES,
  MANIFESTS_DIR,
  SIG_ALGS,
  VERDICTS,
  batchSchema,
  recordPayload,
  recordSchema,
  type AnchorNetwork,
  type CommitmentMode,
  type SigAlg,
  type UnsignedRecord,
  type Verdict,
} from "./schema.js";
import { verifyPayloadSignature } from "./signers.js";

export interface CliIo {
  out: (text: string) => void;
  err: (text: string) => void;
  root?: string;
}

const USAGE = [
  "maglev: Red Team clearance records and the launch gate (schema PROVISIONAL)",
  "",
  "  verify <card-id> | --all [--commit-signature off]   exit 1 when any card is grounded",
  "  fingerprint <card-id>                               print the current hashes",
  "  closure <card-id>                                   check the manifest covers relative imports",
  "  prepare <card-id> --verdict V --reviewer R --findings-ref F --out-dir D [--reason T]",
  "          [--git-commit SHA] [--reviewed-at ISO] [--sig-alg ed25519|ssh-ed25519] [--signer-key-id HEX]",
  "      writes <D>/<id>.unsigned.json and <D>/<id>.payload. Sign the payload yourself. No key is used here.",
  "  finalize <unsigned.json> --signature-file F          verify the signature, then append the record",
  "  anchor plan --out-dir D [--mode merkle-root|concatenated-hashes] [--network testnet|mainnet]",
  "  anchor finalize <draft.json> --signature-file F      verify the signature, then append the batch",
  "  anchor verify                                        recompute every batch",
  "  anchor broadcast                                     not implemented (exit 2)",
].join("\n");

function signatureFrom(file: string, sigAlg: SigAlg): string {
  const text = readFileSync(file, "utf8");
  return sigAlg === "ssh-ed25519" ? Buffer.from(text, "utf8").toString("base64") : text.trim();
}

export async function main(argv: readonly string[], io: CliIo): Promise<number> {
  try {
    const { values, positionals } = parseArgs({
      args: [...argv],
      allowPositionals: true,
      options: {
        all: { type: "boolean" },
        "commit-signature": { type: "string" },
        verdict: { type: "string" },
        reviewer: { type: "string" },
        "findings-ref": { type: "string" },
        reason: { type: "string" },
        "git-commit": { type: "string" },
        "reviewed-at": { type: "string" },
        "sig-alg": { type: "string" },
        "signer-key-id": { type: "string" },
        "out-dir": { type: "string" },
        "signature-file": { type: "string" },
        mode: { type: "string" },
        network: { type: "string" },
      },
    });
    const root = io.root ?? findRepoRoot();
    const [command, arg] = positionals;
    const pick = <T extends string>(
      value: string | undefined,
      allowed: readonly T[],
      name: string,
    ): T | undefined => {
      if (value === undefined) return undefined;
      if (!(allowed as readonly string[]).includes(value))
        throw new Error("--" + name + " must be one of " + allowed.join(", "));
      return value as T;
    };

    switch (command) {
      case "verify": {
        const commitSignature = pick(
          values["commit-signature"],
          ["require", "off"] as const,
          "commit-signature",
        );
        const cards = values.all
          ? readdirSync(join(root, MANIFESTS_DIR))
              .filter((name) => name.endsWith(".json"))
              .map((name) => name.slice(0, -5))
          : arg
            ? [arg]
            : [];
        if (cards.length === 0) throw new Error("give a card id or --all");
        let grounded = 0;
        for (const cardId of cards) {
          const verdict = checkClearance(cardId, {
            root,
            ...(commitSignature ? { commitSignature } : {}),
          });
          if (verdict.status !== "cleared") grounded++;
          io.out(
            verdict.cardId +
              ": " +
              verdict.status.toUpperCase() +
              (verdict.reason ? " (" + verdict.reason + ")" : "") +
              " - " +
              verdict.detail,
          );
        }
        return grounded > 0 ? 1 : 0;
      }
      case "fingerprint": {
        if (!arg) throw new Error("give a card id");
        io.out(JSON.stringify(computeCardHashes(root, arg).hashes, null, 2));
        return 0;
      }
      case "closure": {
        if (!arg) throw new Error("give a card id");
        const { loaded } = computeCardHashes(root, arg);
        const result = undeclaredDependencies(root, loaded.manifest.waveform_paths);
        for (const file of result.missing) io.out("not covered: " + file);
        for (const item of result.unresolved) io.out("unresolved import: " + item);
        if (result.missing.length + result.unresolved.length === 0)
          io.out("manifest covers every relative import");
        return result.missing.length + result.unresolved.length === 0 ? 0 : 1;
      }
      case "prepare": {
        if (!arg) throw new Error("give a card id");
        const verdict = pick(values.verdict, VERDICTS, "verdict") as Verdict | undefined;
        if (!verdict || !values.reviewer || !values["findings-ref"] || !values["out-dir"]) {
          throw new Error("--verdict, --reviewer, --findings-ref and --out-dir are required");
        }
        if (verdict === "cleared") {
          const { loaded } = computeCardHashes(root, arg);
          const gap = undeclaredDependencies(root, loaded.manifest.waveform_paths);
          if (gap.missing.length + gap.unresolved.length > 0) {
            throw new Error(
              "manifest does not cover: " + [...gap.missing, ...gap.unresolved].join(", "),
            );
          }
        }
        const sigAlg = pick(values["sig-alg"], SIG_ALGS, "sig-alg");
        const { unsigned, payload } = prepareRecord({
          root,
          cardId: arg,
          verdict,
          reviewer: values.reviewer,
          findingsRef: values["findings-ref"],
          ...(values.reason !== undefined ? { reason: values.reason } : {}),
          ...(values["git-commit"] !== undefined ? { gitCommit: values["git-commit"] } : {}),
          ...(values["reviewed-at"] !== undefined ? { reviewedAt: values["reviewed-at"] } : {}),
          ...(sigAlg ? { sigAlg } : {}),
          ...(values["signer-key-id"] !== undefined
            ? { signerKeyId: values["signer-key-id"] }
            : {}),
        });
        const outDir = resolve(values["out-dir"]);
        mkdirSync(outDir, { recursive: true });
        const stem = join(outDir, unsigned.record_id);
        writeFileSync(stem + ".unsigned.json", canonicalPretty(unsigned), { flag: "wx" });
        writeFileSync(stem + ".payload", payload, { flag: "wx" });
        io.out("wrote " + stem + ".unsigned.json and " + stem + ".payload");
        io.out(
          "sign the payload, for example: ssh-keygen -Y sign -n an-alq-clearance -f <red-team-key> " +
            stem +
            ".payload",
        );
        return 0;
      }
      case "finalize": {
        if (!arg || !values["signature-file"])
          throw new Error("give <unsigned.json> and --signature-file");
        const unsigned = parseStrictJson(readFileSync(arg, "utf8")) as UnsignedRecord;
        const sigAlg = unsigned.sig_alg;
        const record = finalizeRecord(unsigned, signatureFrom(values["signature-file"], sigAlg));
        const check = verifyPayloadSignature({
          payload: recordPayload(record),
          sigAlg: record.sig_alg,
          signature: record.signature,
          signerKeyId: record.signer_key_id,
          signers: loadSigners(root),
        });
        if (!check.ok) throw new Error("signature rejected: " + check.detail);
        recordSchema.parse(record);
        io.out("wrote " + writeRecordFile(root, record));
        io.out("next: commit it with an SSH-signed commit by the Red Team key (git commit -S)");
        return 0;
      }
      case "anchor": {
        const sub = arg;
        const signers = loadSigners(root);
        if (sub === "plan") {
          if (!values["out-dir"]) throw new Error("--out-dir is required");
          const mode = pick(values.mode, COMMITMENT_MODES, "mode") as CommitmentMode | undefined;
          const network = pick(values.network, ANCHOR_NETWORKS, "network") as
            AnchorNetwork | undefined;
          const draft = planBatch(root, signers, {
            ...(mode ? { mode } : {}),
            ...(network ? { network } : {}),
          });
          if (!draft) {
            io.out("nothing pending: every clearance record is already in a batch");
            return 0;
          }
          const plan = createAnchorBackend("bitcoin", draft.header.network).plan(draft);
          const outDir = resolve(values["out-dir"]);
          mkdirSync(outDir, { recursive: true });
          const stem = join(outDir, "batch-" + String(draft.header.batch_seq).padStart(6, "0"));
          writeFileSync(stem + ".draft.json", canonicalPretty(draft), { flag: "wx" });
          writeFileSync(stem + ".payload", batchSigningPayload(draft), { flag: "wx" });
          io.out(
            "planned " +
              draft.header.commitment_mode +
              " batch " +
              String(draft.header.batch_seq) +
              " on " +
              plan.network,
          );
          io.out("OP_RETURN payload (" + String(plan.byteLength) + " bytes): " + plan.payloadHex);
          io.out("wrote " + stem + ".draft.json and " + stem + ".payload. Nothing was broadcast.");
          return 0;
        }
        if (sub === "finalize") {
          const file = positionals[2];
          if (!file || !values["signature-file"])
            throw new Error("give <draft.json> and --signature-file");
          const draft = parseStrictJson(readFileSync(file, "utf8")) as BatchDraft;
          const sigAlg = pick(values["sig-alg"], SIG_ALGS, "sig-alg") ?? "ssh-ed25519";
          const signerKeyId =
            values["signer-key-id"] ?? (signers.length === 1 ? signers[0]?.keyId : undefined);
          if (!signerKeyId) throw new Error("pass --signer-key-id");
          const batch = finalizeBatch(draft, {
            signerKeyId,
            sigAlg,
            signature: signatureFrom(values["signature-file"], sigAlg),
          });
          batchSchema.parse(batch);
          const previous = loadBatches(root).at(-1) ?? null;
          const result = verifyBatch(batch, signers, previous);
          if (!result.ok) throw new Error("batch rejected: " + result.problems.join("; "));
          io.out("wrote " + writeBatchFile(root, batch));
          return 0;
        }
        if (sub === "verify") {
          const result = verifyBatchChain(root, signers);
          io.out(result.ok ? "all batches verify" : result.problems.join("\n"));
          return result.ok ? 0 : 1;
        }
        if (sub === "broadcast") {
          try {
            await createAnchorBackend("bitcoin", "testnet").broadcast({ payload_hex: "" });
          } catch (error) {
            if (error instanceof NotImplementedError) {
              io.err(error.message);
              return 2;
            }
            throw error;
          }
          return 0;
        }
        throw new Error("anchor needs plan, finalize, verify or broadcast");
      }
      default:
        io.err(USAGE);
        return command === undefined || command === "help" ? 0 : 64;
    }
  } catch (error) {
    io.err("error: " + describe(error));
    return 1;
  }
}
