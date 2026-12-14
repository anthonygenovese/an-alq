// SPDX-License-Identifier: MIT
import { compareBytes, fromHex, sha256, tagBytes, toHex } from "./canonical.js";
import { TAGS } from "./schema.js";

/**
 * Merkle tree for clearance batches (spec section 9, v1.1).
 * leaf = SHA256(tag_leaf ‖ record_hash), node = SHA256(tag_node ‖ left ‖ right).
 * An odd node is promoted unchanged to the next level. It is never duplicated (CVE-2012-2459).
 * Leaves are sorted by bytes and duplicates are rejected, so a batch has one canonical root.
 */

export interface ProofStep {
  /** Where the sibling sits relative to the running hash. */
  position: "left" | "right";
  hash: string;
}

export function leafHash(recordHash: string): Uint8Array {
  return sha256(tagBytes(TAGS.merkleLeaf), fromHex(recordHash));
}

export function nodeHash(left: Uint8Array, right: Uint8Array): Uint8Array {
  return sha256(tagBytes(TAGS.merkleNode), left, right);
}

/** Record hashes sorted by their leaf bytes. Throws on a duplicate. */
export function orderLeaves(recordHashes: readonly string[]): string[] {
  const unique = new Set(recordHashes);
  if (unique.size !== recordHashes.length) throw new Error("duplicate leaf in batch");
  return [...recordHashes].sort((a, b) => compareBytes(leafHash(a), leafHash(b)));
}

export function buildTree(orderedRecordHashes: readonly string[]): {
  root: string;
  proofs: ProofStep[][];
} {
  if (orderedRecordHashes.length === 0) throw new Error("empty batch");
  let level = orderedRecordHashes.map((hash, index) => ({
    hash: leafHash(hash),
    members: [index],
  }));
  const proofs: ProofStep[][] = orderedRecordHashes.map(() => []);
  while (level.length > 1) {
    const next: typeof level = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = level[i + 1];
      if (!left) continue;
      if (!right) {
        next.push(left);
        continue;
      }
      for (const member of left.members)
        proofs[member]?.push({ position: "right", hash: toHex(right.hash) });
      for (const member of right.members)
        proofs[member]?.push({ position: "left", hash: toHex(left.hash) });
      next.push({
        hash: nodeHash(left.hash, right.hash),
        members: [...left.members, ...right.members],
      });
    }
    level = next;
  }
  return { root: toHex(level[0]?.hash ?? new Uint8Array()), proofs };
}

export function verifyProof(recordHash: string, path: readonly ProofStep[], root: string): boolean {
  try {
    let acc = leafHash(recordHash);
    for (const step of path) {
      const sibling = fromHex(step.hash);
      acc = step.position === "right" ? nodeHash(acc, sibling) : nodeHash(sibling, acc);
    }
    return toHex(acc) === root;
  } catch {
    return false;
  }
}
