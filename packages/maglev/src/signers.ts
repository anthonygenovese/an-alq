// SPDX-License-Identifier: MIT
import { createHash, createPublicKey, sign, verify, type KeyObject } from "node:crypto";
import { concatBytes, sha256, toHex, utf8 } from "./canonical.js";
import type { SigAlg } from "./schema.js";

/**
 * Pinned signer list (clearance/allowed_signers, the OpenSSH allowed_signers format) and
 * signature verification for clearance records and batch headers.
 * Platform crypto only: node:crypto Ed25519. No private key is ever read here.
 */

export const RECORD_NAMESPACE = "an-alq-clearance";

export interface AllowedSigner {
  principal: string;
  namespaces: string[];
  blob: Uint8Array;
  /** Lowercase hex SHA-256 of the SSH public key blob. This is signer_key_id. */
  keyId: string;
  publicKey: KeyObject;
}

class Reader {
  private offset = 0;
  constructor(private readonly buf: Uint8Array) {}
  u32(): number {
    if (this.offset + 4 > this.buf.length) throw new Error("truncated");
    const view = new DataView(this.buf.buffer, this.buf.byteOffset + this.offset, 4);
    this.offset += 4;
    return view.getUint32(0);
  }
  bytes(): Uint8Array {
    const length = this.u32();
    if (this.offset + length > this.buf.length) throw new Error("truncated");
    const out = this.buf.slice(this.offset, this.offset + length);
    this.offset += length;
    return out;
  }
  done(): boolean {
    return this.offset === this.buf.length;
  }
}

export function sshString(bytes: Uint8Array): Uint8Array {
  const prefix = new Uint8Array(4);
  new DataView(prefix.buffer).setUint32(0, bytes.length);
  return concatBytes(prefix, bytes);
}

function publicKeyFromBlob(blob: Uint8Array): KeyObject {
  const reader = new Reader(blob);
  if (new TextDecoder().decode(reader.bytes()) !== "ssh-ed25519")
    throw new Error("not an ssh-ed25519 key");
  const key = reader.bytes();
  if (key.length !== 32 || !reader.done()) throw new Error("bad ssh-ed25519 key blob");
  return createPublicKey({
    key: { kty: "OKP", crv: "Ed25519", x: Buffer.from(key).toString("base64url") },
    format: "jwk",
  });
}

function tokenize(line: string): string[] {
  const out: string[] = [];
  let current = "";
  let quoted = false;
  for (const ch of line) {
    if (ch === '"') {
      quoted = !quoted;
      current += ch;
    } else if (!quoted && /\s/.test(ch)) {
      if (current) out.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  if (quoted) throw new Error("unterminated quote");
  if (current) out.push(current);
  return out;
}

/** Parses the pinned signer list. Any malformed or non-Ed25519 line throws: fail closed. */
export function parseAllowedSigners(text: string): AllowedSigner[] {
  const signers: AllowedSigner[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line === "" || line.startsWith("#")) continue;
    const tokens = tokenize(line);
    const keyIndex = tokens.findIndex(
      (token, i) => i > 0 && /^(?:ssh-|ecdsa-|sk-|rsa-)/.test(token),
    );
    if (keyIndex < 0) throw new Error("allowed_signers line has no key");
    if (tokens[keyIndex] !== "ssh-ed25519")
      throw new Error("allowed_signers: only ssh-ed25519 keys are supported");
    const options = tokens.slice(1, keyIndex).join(",");
    const namespaces = /namespaces="([^"]*)"/.exec(options)?.[1]?.split(",") ?? [];
    const blob = new Uint8Array(Buffer.from(tokens[keyIndex + 1] ?? "", "base64"));
    const publicKey = publicKeyFromBlob(blob);
    signers.push({
      principal: tokens[0] ?? "",
      namespaces,
      blob,
      keyId: toHex(sha256(blob)),
      publicKey,
    });
  }
  return signers;
}

export function sshBlobOf(publicKey: KeyObject): Uint8Array {
  const jwk = publicKey.export({ format: "jwk" });
  if (jwk.kty !== "OKP" || jwk.crv !== "Ed25519" || typeof jwk.x !== "string") {
    throw new Error("not an Ed25519 public key");
  }
  return concatBytes(
    sshString(utf8("ssh-ed25519")),
    sshString(new Uint8Array(Buffer.from(jwk.x, "base64url"))),
  );
}

export function keyIdOf(publicKey: KeyObject): string {
  return toHex(sha256(sshBlobOf(publicKey)));
}

/** One allowed_signers line for a public key. Used by tests and by Red Team's key setup docs. */
export function allowedSignersLine(
  publicKey: KeyObject,
  principal: string,
  namespaces: string[],
): string {
  const blob = Buffer.from(sshBlobOf(publicKey)).toString("base64");
  return principal + ' namespaces="' + namespaces.join(",") + '" ssh-ed25519 ' + blob + "\n";
}

/** Signs with a key the caller supplies. Used by tests with throwaway keys only. */
export function signEd25519(payload: Uint8Array, privateKey: KeyObject): string {
  return Buffer.from(sign(null, payload, privateKey)).toString("base64");
}

export interface SigCheck {
  ok: boolean;
  detail: string;
}

function sshSigSignedData(namespace: string, hashAlg: string, payload: Uint8Array): Uint8Array {
  if (hashAlg !== "sha256" && hashAlg !== "sha512") throw new Error("unsupported hash " + hashAlg);
  const digest = new Uint8Array(createHash(hashAlg).update(payload).digest());
  return concatBytes(
    utf8("SSHSIG"),
    sshString(utf8(namespace)),
    sshString(new Uint8Array()),
    sshString(utf8(hashAlg)),
    sshString(digest),
  );
}

function verifySshSignature(
  payload: Uint8Array,
  signatureB64: string,
  signer: AllowedSigner,
): SigCheck {
  const armored = Buffer.from(signatureB64, "base64").toString("utf8");
  const match = /-----BEGIN SSH SIGNATURE-----([\s\S]*?)-----END SSH SIGNATURE-----/.exec(armored);
  if (!match) return { ok: false, detail: "not an SSH signature" };
  const raw = new Uint8Array(Buffer.from((match[1] ?? "").replace(/\s+/g, ""), "base64"));
  const magic = new TextDecoder().decode(raw.slice(0, 6));
  if (magic !== "SSHSIG") return { ok: false, detail: "bad SSH signature magic" };
  const reader = new Reader(raw.slice(6));
  if (reader.u32() !== 1) return { ok: false, detail: "unsupported SSH signature version" };
  const blob = reader.bytes();
  const namespace = new TextDecoder().decode(reader.bytes());
  reader.bytes(); // reserved
  const hashAlg = new TextDecoder().decode(reader.bytes());
  const sigBlob = new Reader(reader.bytes());
  if (!reader.done()) return { ok: false, detail: "trailing data in SSH signature" };
  if (toHex(blob) !== toHex(signer.blob))
    return { ok: false, detail: "signature key differs from signer_key_id" };
  if (namespace !== RECORD_NAMESPACE) return { ok: false, detail: "wrong SSH signature namespace" };
  if (new TextDecoder().decode(sigBlob.bytes()) !== "ssh-ed25519")
    return { ok: false, detail: "not an ed25519 signature" };
  const signature = sigBlob.bytes();
  const good = verify(
    null,
    sshSigSignedData(namespace, hashAlg, payload),
    signer.publicKey,
    signature,
  );
  return good ? { ok: true, detail: "ok" } : { ok: false, detail: "SSH signature does not verify" };
}

/**
 * Verifies a signature over payload against the pinned list. The signer must be listed with
 * the an-alq-clearance namespace and its key id must equal signer_key_id. Never throws.
 */
export function verifyPayloadSignature(args: {
  payload: Uint8Array;
  sigAlg: SigAlg;
  signature: string;
  signerKeyId: string;
  signers: readonly AllowedSigner[];
}): SigCheck {
  try {
    const signer = args.signers.find(
      (candidate) =>
        candidate.keyId === args.signerKeyId && candidate.namespaces.includes(RECORD_NAMESPACE),
    );
    if (!signer) return { ok: false, detail: "signer_key_id is not an allowed Red Team signer" };
    if (args.sigAlg === "ssh-ed25519")
      return verifySshSignature(args.payload, args.signature, signer);
    const bytes = Buffer.from(args.signature, "base64");
    if (bytes.length !== 64) return { ok: false, detail: "ed25519 signature must be 64 bytes" };
    return verify(null, args.payload, signer.publicKey, bytes)
      ? { ok: true, detail: "ok" }
      : { ok: false, detail: "signature does not verify" };
  } catch (error) {
    return {
      ok: false,
      detail: "signature check failed: " + (error instanceof Error ? error.message : String(error)),
    };
  }
}
