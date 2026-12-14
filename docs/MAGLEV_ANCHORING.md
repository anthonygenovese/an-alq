# Maglev clearance anchoring (v1.1 design and stub)

**Status: PROVISIONAL, planning only.** Nothing here builds a transaction, holds a key or wallet, or touches a network. The broadcast step throws `NotImplementedError`.

## Goal

Bitcoin as an outside notary: one transaction per batch fixes, at a block time Git cannot rewrite, that a set of signed Red Team clearance records existed. It adds a time bound. It does **not** replace the signature: a clearance still counts only when its record signature verifies against a pinned Red Team signer, and any fingerprint drift still grounds the card.

## What goes on-chain

Only hashes. One OP_RETURN output per batch, at most 80 bytes:

```
"ANAQ" (4) ‖ version 0x01 (1) ‖ batch_seq (4, big endian) ‖ 32-byte Merkle root     = 41 bytes
```

No card data, text or identifiers beyond the fixed tag. An option, `concatenated-hashes`, puts up to two 32-byte record hashes directly in the payload (73 bytes). Larger batches must use the Merkle root.

## Batch

- Leaves are `record_hash` values of signed clearance records, so a leaf commits to the card id, version, content, metadata, verdict, reviewer and time.
- `leaf = SHA256(tag_leaf ‖ record_hash)`, `node = SHA256(tag_node ‖ left ‖ right)`. An odd node is promoted unchanged, never duplicated (CVE-2012-2459). Leaves are sorted by bytes and duplicates are rejected.
- Each batch keeps per-record inclusion proofs, the ordered leaf list, and the full records.
- The batch header (`batch_seq`, `prev_batch_root`, `commitment_mode`, `batch_root`, `leaf_count`, `created_at`, `chain`, `network`) is **signed by Red Team** with the same pinned key as records. Batches chain by `batch_seq` and `prev_batch_root`, and no record may appear in two batches.
- `anchor.txid` is `null` until a real broadcast exists. `planned` batches must have no txid.
- The signed batch record schema is in `packages/maglev/src/schema.ts`, next to the clearance record schema. Files live in `clearance/batches/<seq>.json`.

## Network

`testnet` first and the default. `mainnet` only when asked for explicitly.

## Interface

`AnchorBackend { chain, network, plan(batch), broadcast(batch) }`. `BitcoinAnchorBackend` plans and refuses to broadcast. Another chain, Solana for example, is a new class plus one entry in `ANCHOR_CHAINS`; the batch format does not change.

## Verification (offline part, implemented)

`verifyBatch` recomputes the header signature, every embedded record's signature and hash, leaf order, the root, every proof, the payload bytes, the chain link and the txid rules. `verifyBatchChain` does that for all batches in order.

## Not built (needs decisions or a later phase)

- Broadcast, fees, wallet and key handling, confirmation tracking.
- Checking a txid against the chain and comparing the OP_RETURN with the batch.
- The second copy of batch preimages outside Git. If preimages are missing or do not recompute to the anchored root, every card in that batch must be grounded. That rule is not yet wired into the gate, because no batch can be anchored yet.
- Revoking an anchored clearance: the anchor stays; a later signed `revoked` record is what checks read.

## CLI

```
maglev anchor plan --out-dir /abs/dir [--mode merkle-root|concatenated-hashes] [--network testnet|mainnet]
maglev anchor finalize <draft.json> --signature-file <sig> [--sig-alg ed25519|ssh-ed25519]
maglev anchor verify
maglev anchor broadcast        # prints "not implemented", exit 2
```
