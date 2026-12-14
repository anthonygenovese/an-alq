// SPDX-License-Identifier: MIT
import { existsSync, linkSync, mkdirSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { canonicalJson, parseStrictJson } from "./canonical.js";
import { describe, readInsideRoot } from "./fingerprint.js";
import {
  RECORDS_DIR,
  parseRecord,
  recordFileName,
  recordPathFor,
  type ClearanceRecord,
} from "./schema.js";

export interface LoadedRecord {
  record: ClearanceRecord;
  /** Repo-relative path of the record file. */
  path: string;
}

export interface RecordSet {
  records: LoadedRecord[];
  problems: string[];
}

/** Reads every file under clearance/records/<card-id>/. Anything unreadable or odd is a problem. */
export function loadRecords(root: string, cardId: string): RecordSet {
  const relDir = RECORDS_DIR + "/" + cardId;
  const dir = join(root, relDir);
  const out: RecordSet = { records: [], problems: [] };
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = relDir + "/" + entry.name;
    if (!entry.isFile() || !/^[0-9]+-[0-9a-f-]{36}\.json$/.test(entry.name)) {
      out.problems.push(path + ": unexpected entry in records directory");
      continue;
    }
    try {
      const text = new TextDecoder("utf-8", { fatal: true }).decode(readInsideRoot(root, path));
      const record = parseRecord(parseStrictJson(text));
      if (record.card_id !== cardId) throw new Error("card_id does not match the directory");
      if (recordFileName(record) !== entry.name)
        throw new Error("file name does not match the record");
      out.records.push({ record, path });
    } catch (error) {
      out.problems.push(path + ": " + describe(error));
    }
  }
  out.records.sort((a, b) => a.record.card_version - b.record.card_version);
  return out;
}

export interface ChainResult {
  head: ClearanceRecord | null;
  fork: boolean;
  problems: string[];
  /** record_hash values named by some record's supersedes field. */
  superseded: Set<string>;
}

/**
 * Orders one card's records by prev_record. Exactly one chain is allowed. Two records with the
 * same prev_record (a fork), a missing parent, or a skipped card_version are problems.
 */
export function analyzeChain(loaded: readonly LoadedRecord[]): ChainResult {
  const problems: string[] = [];
  const byHash = new Map<string, ClearanceRecord>();
  for (const { record } of loaded) {
    if (byHash.has(record.record_hash))
      problems.push("duplicate record_hash " + record.record_hash);
    byHash.set(record.record_hash, record);
  }
  const children = new Map<string, ClearanceRecord[]>();
  const superseded = new Set<string>();
  for (const { record } of loaded) {
    const key = record.prev_record ?? "ROOT";
    children.set(key, [...(children.get(key) ?? []), record]);
    if (record.prev_record !== null) {
      const parent = byHash.get(record.prev_record);
      if (!parent) problems.push(record.record_id + ": prev_record not found");
      else if (record.card_version !== parent.card_version + 1) {
        problems.push(record.record_id + ": card_version must be the previous version plus 1");
      }
    }
    if (record.supersedes !== null) {
      if (!byHash.has(record.supersedes))
        problems.push(record.record_id + ": supersedes names no record");
      superseded.add(record.supersedes);
    }
  }
  let fork = false;
  for (const [key, list] of children) {
    if (list.length > 1) {
      fork = true;
      problems.push("fork: " + String(list.length) + " records claim prev_record " + key);
    }
  }
  const walked: ClearanceRecord[] = [];
  let current = children.get("ROOT")?.[0];
  while (current && !walked.includes(current)) {
    walked.push(current);
    current = children.get(current.record_hash)?.[0];
  }
  if (!fork && walked.length !== loaded.length)
    problems.push("records do not form one connected chain");
  return { head: walked.at(-1) ?? null, fork, problems, superseded };
}

/**
 * Appends a finished, signed record. Never overwrites: the file is created exclusively, so an
 * existing record can only be superseded by a newer one.
 */
export function writeRecordFile(root: string, record: ClearanceRecord): string {
  const rel = recordPathFor(record);
  const full = join(root, rel);
  mkdirSync(dirname(full), { recursive: true });
  const temp = full + ".tmp-" + record.record_id;
  writeFileSync(temp, canonicalPretty(record), { flag: "wx" });
  try {
    linkSync(temp, full); // fails if the target exists
  } finally {
    unlinkSync(temp);
  }
  return rel;
}

export function canonicalPretty(value: unknown): string {
  // Stable, readable, newline-terminated. Keys follow the canonical order.
  const sorted = parseStrictJson(canonicalJson(value));
  return JSON.stringify(sorted, null, 2) + "\n";
}
