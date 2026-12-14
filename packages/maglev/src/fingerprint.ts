// SPDX-License-Identifier: MIT
import { readFileSync, realpathSync, statSync } from "node:fs";
import { join, sep } from "node:path";
import {
  NUL,
  canonicalJson,
  compareBytes,
  normalizeCode,
  parseStrictJson,
  sha256,
  tagBytes,
  toHex,
  utf8,
} from "./canonical.js";
import {
  TAGS,
  manifestPathFor,
  parseManifest,
  isSafeRelativePath,
  type CardManifest,
} from "./schema.js";

const MAX_FILE_BYTES = 8 * 1024 * 1024;

export interface ContentHashes {
  emitter_data_hash: string;
  waveform_code_hash: string;
  metadata_hash: string;
  content_hash: string;
}

export interface HashInputs {
  manifestPath: string;
  manifestCanonical: string;
  dataFiles: { path: string; json: unknown }[];
  waveformFiles: { path: string; normalized: Uint8Array }[];
  metadata: unknown;
}

/** Which part of a card could not be read. Mapped to a grounding reason by the gate. */
export class CoveredFileError extends Error {
  constructor(
    readonly part: "manifest" | "data" | "code",
    message: string,
  ) {
    super(message);
    this.name = "CoveredFileError";
  }
}

/**
 * Pure hash derivation (spec section 4). Digests inside preimages are raw 32-byte values.
 * SPEC GAP: manifest_hash is not defined in the spec. Here it is the waveform-file hash of the
 * manifest's canonical JSON, taken under the manifest's own path.
 */
export function deriveHashes(input: HashInputs): ContentHashes {
  const dataObject = Object.create(null) as Record<string, unknown>;
  for (const file of input.dataFiles) dataObject[file.path] = file.json;
  const emitter = sha256(tagBytes(TAGS.emitterData), utf8(canonicalJson(dataObject)));

  const fileHash = (path: string, bytes: Uint8Array): Uint8Array =>
    sha256(tagBytes(TAGS.waveformFile), utf8(path), NUL, bytes);
  const manifestHash = fileHash(input.manifestPath, utf8(input.manifestCanonical));
  const sorted = [...input.waveformFiles].sort((a, b) => compareBytes(utf8(a.path), utf8(b.path)));
  const parts: Uint8Array[] = [tagBytes(TAGS.waveformCode), manifestHash];
  for (const file of sorted) parts.push(utf8(file.path), NUL, fileHash(file.path, file.normalized));
  const waveform = sha256(...parts);

  const metadata = sha256(tagBytes(TAGS.cardMeta), utf8(canonicalJson(input.metadata)));
  const content = sha256(tagBytes(TAGS.content), emitter, waveform, metadata);
  return {
    emitter_data_hash: toHex(emitter),
    waveform_code_hash: toHex(waveform),
    metadata_hash: toHex(metadata),
    content_hash: toHex(content),
  };
}

/** Resolves a repo-relative path to a regular file that really lives inside root. */
export function readInsideRoot(root: string, rel: string): Uint8Array {
  if (!isSafeRelativePath(rel)) throw new Error("unsafe path " + rel);
  const realRoot = realpathSync(root);
  const real = realpathSync(join(realRoot, rel));
  if (!real.startsWith(realRoot + sep)) throw new Error("path escapes the repo: " + rel);
  const info = statSync(real);
  if (!info.isFile()) throw new Error("not a regular file: " + rel);
  if (info.size > MAX_FILE_BYTES) throw new Error("file too large: " + rel);
  return new Uint8Array(readFileSync(real));
}

export interface LoadedManifest {
  manifest: CardManifest;
  manifestPath: string;
  canonical: string;
  metadata: unknown;
}

export function loadManifest(root: string, cardId: string): LoadedManifest {
  const manifestPath = manifestPathFor(cardId);
  let raw: unknown;
  try {
    raw = parseStrictJson(
      new TextDecoder("utf-8", { fatal: true }).decode(readInsideRoot(root, manifestPath)),
    );
  } catch (error) {
    throw new CoveredFileError("manifest", "cannot read manifest: " + describe(error));
  }
  try {
    const manifest = parseManifest(raw);
    if (manifest.card_id !== cardId) throw new Error("manifest card_id does not match");
    const metadata = (raw as { metadata: unknown }).metadata;
    return { manifest, manifestPath, canonical: canonicalJson(raw), metadata };
  } catch (error) {
    throw new CoveredFileError("manifest", "invalid manifest: " + describe(error));
  }
}

export function computeCardHashes(
  root: string,
  cardId: string,
): { loaded: LoadedManifest; hashes: ContentHashes } {
  const loaded = loadManifest(root, cardId);
  const dataFiles = loaded.manifest.emitter_data_paths.map((path) => {
    try {
      const text = new TextDecoder("utf-8", { fatal: true }).decode(readInsideRoot(root, path));
      return { path, json: parseStrictJson(text) };
    } catch (error) {
      throw new CoveredFileError("data", path + ": " + describe(error));
    }
  });
  const waveformFiles = loaded.manifest.waveform_paths.map((path) => {
    try {
      return { path, normalized: normalizeCode(readInsideRoot(root, path)) };
    } catch (error) {
      throw new CoveredFileError("code", path + ": " + describe(error));
    }
  });
  let hashes: ContentHashes;
  try {
    hashes = deriveHashes({
      manifestPath: loaded.manifestPath,
      manifestCanonical: loaded.canonical,
      dataFiles,
      waveformFiles,
      metadata: loaded.metadata,
    });
  } catch (error) {
    throw new CoveredFileError("data", "cannot canonicalize: " + describe(error));
  }
  return { loaded, hashes };
}

export function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
