# Maglev clearance records and the launch gate

**Status: PROVISIONAL.** The record format follows Red Team's recommended spec (2026-12-14). The project owner has not approved it as final. Five calls are open, listed at the end. The whole format lives in one module, `packages/maglev/src/schema.ts`, so adopting a final format is a change there plus a schema version bump.

The idea: a card rides the maglev track only while it matches exactly what Red Team cleared. Verification is not a one-time event. It is checked on every launch.

## What is checked on every launch

`checkClearance(cardId)` in `packages/maglev` returns **cleared** or **grounded** with a reason. It never throws, and any error grounds the card.

1. The card has a covered-file manifest, and a pinned Red Team signer exists.
2. Every record for the card has a valid schema, a correct `record_hash`, and a **signature that verifies against a signer pinned in `clearance/allowed_signers`**. A valid hash alone proves nothing: anyone can compute one.
3. The records form one chain (`prev_record`). Two records claiming the same parent is a fork and grounds the card.
4. The latest record's verdict is `cleared` and nothing supersedes it. `blocked`, `revoked`, `superseded` ground the card. A later signed `cleared` record restores it.
5. If the caller names a `card_version`, it equals the cleared version.
6. v1 signed-commit rule: the commit that added each record file is SSH-signed by the pinned key, and the file is unmodified. Callers without git history opt out explicitly with `commitSignature: "off"`, and then rely on the record signature alone.
7. The content hash is recomputed from the files as they are now and compared with the record. Any change to the emitter data, a waveform file, the manifest or the review metadata grounds the card until Red Team clears it again.

Grounding reasons: `no_clearance`, `schema_invalid`, `signature_invalid`, `unsigned_commit`, `not_cleared`, `fork`, `version_mismatch`, `data_mismatch`, `code_mismatch`, `metadata_mismatch`, `gate_error`.

`launchCard(cardId, launch)` runs the callback only for a cleared card. **No maglev track or card launcher exists in the repo yet**, so nothing calls it. When one is added, its launch path must go through this gate.

## Files

| Path                                                          | What                                                                                                               |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `clearance/manifests/<card_id>.json`                          | Covered files (emitter data paths, waveform source paths) and review metadata. Sorted. Itself covered by the hash. |
| `clearance/records/<card_id>/<card_version>-<record_id>.json` | One signed record per file. Append only.                                                                           |
| `clearance/allowed_signers`                                   | Pinned Red Team public key(s). Changed only by the project owner. Ships with no key, so every card is grounded.    |
| `clearance/batches/<seq>.json`                                | Signed anchor batches (v1.1, see MAGLEV_ANCHORING.md).                                                             |

Records are never edited or deleted. To revoke, add a signed `revoked` record that names the revoked record in `supersedes`.

## Hashes

SHA-256 from `node:crypto` only. The repo's `apps/relay/src/sha256.ts` and the FNV-based `fingerprint.ts` are not used. Every hash input starts with a domain tag (ASCII plus one 0x00 byte). Digests inside preimages are raw 32-byte values. Hashes are written as lowercase hex.

- `emitter_data_hash = SHA256(tag_emitter ‖ canonical_json({path: parsed_json, ...}))`
- `file_hash = SHA256(tag_wf_file ‖ path ‖ 0x00 ‖ normalized_bytes)`
- `waveform_code_hash = SHA256(tag_wf_code ‖ manifest_hash ‖ Σ(path ‖ 0x00 ‖ file_hash))`, paths sorted by bytes
- `metadata_hash = SHA256(tag_meta ‖ canonical_json(manifest.metadata))`
- `content_hash = SHA256(tag_content ‖ emitter_data_hash ‖ waveform_code_hash ‖ metadata_hash)`
- `record_hash = SHA256(tag_record ‖ canonical_json(record without signature and record_hash))`; the signature is over the same bytes.

Canonical JSON: UTF-8, no BOM, Unicode NFC, keys sorted by code point, no duplicate keys, no whitespace, shortest round-trip numbers, no -0 / NaN / Infinity, no lone surrogates. Canonical code: strict UTF-8, no BOM, LF line endings, one final newline, nothing else normalized (comments and whitespace count). Build output, tests, `node_modules` and lockfiles are not covered unless the manifest lists them.

## Red Team workflow (no key is ever on the box)

```
pnpm --filter @an-alq/maglev cli prepare <card> --verdict cleared --reviewer "AN-ALQ Red Team" \
  --findings-ref <path-or-url> --out-dir /abs/dir        # writes <id>.unsigned.json and <id>.payload
ssh-keygen -Y sign -n an-alq-clearance -f <red-team-key> /abs/dir/<id>.payload   # on the signer's machine
pnpm --filter @an-alq/maglev cli finalize /abs/dir/<id>.unsigned.json --signature-file /abs/dir/<id>.payload.sig
git add clearance && git commit -S -m "chore(clearance): <card> v<n> <record_hash>"   # signed with the same key
pnpm --filter @an-alq/maglev cli verify --all
```

`prepare` refuses to clear a card whose manifest misses a relative import of a listed file. `finalize` verifies the signature before it writes anything. Use absolute paths: pnpm runs the CLI from the package folder.

## Key setup the owner needs (nothing here creates or touches a key)

1. The Red Team signer makes an Ed25519 key on a machine that is not the shared box and not CI. The private key never leaves it.
2. The owner adds the **public** key to `clearance/allowed_signers`:
   `red-team namespaces="git,an-alq-clearance" ssh-ed25519 AAAA...`.
   `an-alq-clearance` covers record and batch signatures. `git` is needed because git always signs commits in the namespace `git`.
3. Optional but recommended: a repo rule that requires signed commits on the branch that holds records. This change was not made here.

## How Red Team's findings are handled

| #          | Finding                                           | Handling                                                                                                                                                                                                                                                             |
| ---------- | ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 Critical | An unsigned content hash is forgeable             | A clearance counts only with a signature that verifies against a pinned signer. Tests cover a stranger's key, a stolen key id with the wrong key, and an edited record with a fixed-up hash.                                                                         |
| 2 High     | Rewritten Git records leave the anchor unreadable | Batch files keep the ordered leaf list, the full records and the signed header, and verification recomputes the root from them. The second copy outside Git is not built: where it lives is an open call. Anchoring is plan-only, so no gate path depends on it yet. |
| 3 High     | Replay and substitution of batched hashes         | The leaf is the hash of the whole signed record. Leaf and node tags differ, odd nodes are promoted not duplicated, duplicate leaves are rejected, batches chain with `batch_seq` and `prev_batch_root`, and a revocation is a later signed record.                   |
| 4 High     | Re-minting carries a clearance over               | `card_id`, `card_version` and `metadata_hash` are in the signed record. A metadata change grounds the card. Which fields count is an open call.                                                                                                                      |
| 5 High     | The v1 signed-commit fallback is not enforced     | The gate verifies the adding commit against `clearance/allowed_signers` and refuses unsigned, wrong-key, GPG, edited, untracked and shallow cases. Requiring signed commits on the branch is a repo rule the owner must set.                                         |
| 6 Medium   | The check must compute auto-grounding itself      | The gate recomputes the content hash on every call.                                                                                                                                                                                                                  |
| 7 Medium   | Hand-rolled crypto                                | `node:crypto` SHA-256 and Ed25519 only.                                                                                                                                                                                                                              |
| 8 Low      | Canonicalization undefined                        | Implemented as above, with pinned golden vectors.                                                                                                                                                                                                                    |

## Choices made where the spec was silent ("SPEC GAP")

- `manifest_hash` is the waveform-file hash of the manifest's canonical JSON under its own path.
- Review metadata is a free-form object inside the manifest until the owner approves the field list.
- Emitter data is the set of JSON files in `emitter_data_paths`, hashed as one object keyed by path. Emitter data that lives in a TypeScript module (such as the library in `packages/emitters`) is covered as waveform code, byte for byte.
- The signed batch header and the concatenated-hash batch root have tags the spec did not list.
- GPG-signed commits are not accepted: a GPG signature cannot be pinned to `allowed_signers`.
- The spec names the commit namespace `an-alq-clearance`. Git always uses `git` for commits, so that namespace applies to record and batch signatures only.
- Any invalid or unexpected file in a card's records folder grounds the card. That fails closed, and it also means a junk file can ground a card until it is removed.
- Dependencies on files outside the manifest are only checked at `prepare` time (relative imports). Workspace package imports and installed packages must be listed by hand or are not covered.

## Open calls for the owner

1. Signature type: Ed25519 direct or SSH signatures (both verify today; the CLI flow uses SSH).
2. Where the private key lives and who operates it.
3. Which metadata fields count as review-relevant.
4. Where the copy of batch preimages outside Git lives.
5. Whether lockfiles are covered files.
