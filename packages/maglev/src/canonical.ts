// SPDX-License-Identifier: MIT
import { createHash } from "node:crypto";

/**
 * Byte helpers, platform SHA-256 (node:crypto only) and the canonical encodings.
 * Deliberately does NOT use apps/relay/src/sha256.ts or fingerprint.ts.
 *
 * Canonical JSON: UTF-8 (no BOM), Unicode NFC for every string and key, keys sorted by
 * code point (equal to UTF-8 byte order), no duplicate keys, no insignificant whitespace,
 * shortest round-trip numbers, no -0, NaN or Infinity, no lone surrogates.
 *
 * Canonical code text: UTF-8 (strict), no BOM, LF line endings, one final newline.
 * Nothing else is normalized, so comments and whitespace count.
 */

const MAX_DEPTH = 128;
const encoder = new TextEncoder();
const ZERO = new Uint8Array([0]);
const LONE_SURROGATE = /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/;

export const NUL = ZERO;

export function utf8(text: string): Uint8Array {
  return encoder.encode(text);
}

export function concatBytes(...parts: Uint8Array[]): Uint8Array {
  let length = 0;
  for (const part of parts) length += part.length;
  const out = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

export function sha256(...parts: Uint8Array[]): Uint8Array {
  return new Uint8Array(
    createHash("sha256")
      .update(concatBytes(...parts))
      .digest(),
  );
}

export function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function fromHex(hex: string): Uint8Array {
  if (!/^(?:[0-9a-f]{2})*$/.test(hex)) throw new Error("not lowercase hex");
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export function compareBytes(a: Uint8Array, b: Uint8Array): number {
  const length = Math.min(a.length, b.length);
  for (let i = 0; i < length; i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    if (x !== y) return x < y ? -1 : 1;
  }
  return a.length === b.length ? 0 : a.length < b.length ? -1 : 1;
}

/** Domain tag: ASCII text followed by one 0x00 byte. */
export function tagBytes(tag: string): Uint8Array {
  return concatBytes(utf8(tag), ZERO);
}

// ---- strict JSON reader: rejects duplicate keys, trailing text and anything non-JSON ----

// JSON forbids raw control characters inside strings, so the pattern must name them.
// eslint-disable-next-line no-control-regex
const STRING_RE = /"(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"/y;
const NUMBER_RE = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;

export function parseStrictJson(input: string): unknown {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  let pos = 0;
  const fail = (message: string): never => {
    throw new Error("invalid JSON at offset " + String(pos) + ": " + message);
  };
  const skip = (): void => {
    while (pos < text.length && " \t\n\r".includes(text.charAt(pos))) pos++;
  };
  const readString = (): string => {
    STRING_RE.lastIndex = pos;
    const match = STRING_RE.exec(text);
    if (!match) return fail("bad string");
    pos += match[0].length;
    return JSON.parse(match[0]) as string;
  };
  const readValue = (depth: number): unknown => {
    if (depth > MAX_DEPTH) return fail("nesting too deep");
    skip();
    const c = text.charAt(pos);
    if (c === "{") {
      pos++;
      const out = Object.create(null) as Record<string, unknown>;
      skip();
      if (text.charAt(pos) === "}") {
        pos++;
        return out;
      }
      for (;;) {
        skip();
        if (text.charAt(pos) !== '"') return fail("expected a key");
        const key = readString();
        if (Object.hasOwn(out, key)) return fail("duplicate key " + JSON.stringify(key));
        skip();
        if (text.charAt(pos) !== ":") return fail("expected a colon");
        pos++;
        out[key] = readValue(depth + 1);
        skip();
        const next = text.charAt(pos);
        pos++;
        if (next === ",") continue;
        if (next === "}") return out;
        return fail("expected , or }");
      }
    }
    if (c === "[") {
      pos++;
      const out: unknown[] = [];
      skip();
      if (text.charAt(pos) === "]") {
        pos++;
        return out;
      }
      for (;;) {
        out.push(readValue(depth + 1));
        skip();
        const next = text.charAt(pos);
        pos++;
        if (next === ",") continue;
        if (next === "]") return out;
        return fail("expected , or ]");
      }
    }
    if (c === '"') return readString();
    for (const [word, value] of [
      ["true", true],
      ["false", false],
      ["null", null],
    ] as const) {
      if (text.startsWith(word, pos)) {
        pos += word.length;
        return value;
      }
    }
    NUMBER_RE.lastIndex = pos;
    const match = NUMBER_RE.exec(text);
    if (!match) return fail("unexpected character");
    pos += match[0].length;
    return Number(match[0]);
  };
  const result = readValue(0);
  skip();
  if (pos !== text.length) fail("trailing characters");
  return result;
}

// ---- canonical JSON ----

function nfc(text: string): string {
  if (LONE_SURROGATE.test(text)) throw new Error("canonicalJson: lone surrogate in string");
  return text.normalize("NFC");
}

export function canonicalJson(value: unknown): string {
  return encode(value, 0);
}

function encode(value: unknown, depth: number): string {
  if (depth > MAX_DEPTH) throw new Error("canonicalJson: nesting too deep");
  if (value === null) return "null";
  switch (typeof value) {
    case "boolean":
      return value ? "true" : "false";
    case "string":
      return JSON.stringify(nfc(value));
    case "number":
      if (!Number.isFinite(value)) throw new Error("canonicalJson: non-finite number");
      if (Object.is(value, -0)) throw new Error("canonicalJson: negative zero");
      return String(value);
    case "object":
      break;
    default:
      throw new Error("canonicalJson: unsupported type " + typeof value);
  }
  if (Array.isArray(value)) {
    return "[" + value.map((item) => encode(item, depth + 1)).join(",") + "]";
  }
  const proto: unknown = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) {
    throw new Error("canonicalJson: only plain objects are allowed");
  }
  const record = value as Record<string, unknown>;
  const entries = Object.keys(record).map((key) => ({ key: nfc(key), value: record[key] }));
  entries.sort((a, b) => compareBytes(utf8(a.key), utf8(b.key)));
  for (let i = 1; i < entries.length; i++) {
    if (entries[i]?.key === entries[i - 1]?.key) throw new Error("canonicalJson: duplicate key");
  }
  return (
    "{" +
    entries
      .map((entry) => JSON.stringify(entry.key) + ":" + encode(entry.value, depth + 1))
      .join(",") +
    "}"
  );
}

// ---- canonical code text ----

export function normalizeCode(bytes: Uint8Array): Uint8Array {
  const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  const noBom = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const lf = noBom.replace(/\r\n?/g, "\n");
  return utf8(lf.endsWith("\n") ? lf : lf + "\n");
}
