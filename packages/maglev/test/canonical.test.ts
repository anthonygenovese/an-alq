// SPDX-License-Identifier: MIT
import { describe, expect, it } from "vitest";
import {
  canonicalJson,
  fromHex,
  normalizeCode,
  parseStrictJson,
  sha256,
  tagBytes,
  toHex,
  utf8,
} from "../src/canonical.js";
import { deriveHashes } from "../src/fingerprint.js";

describe("canonical JSON", () => {
  it("ignores key order and whitespace", () => {
    const a = canonicalJson(parseStrictJson('{"b":1,"a":[2,{"d":1,"c":2}]}'));
    const b = canonicalJson(parseStrictJson('{ "a": [2, {"c":2, "d":1}],\n "b": 1 }'));
    expect(a).toBe(b);
    expect(a).toBe('{"a":[2,{"c":2,"d":1}],"b":1}');
  });

  it("sorts keys by code point, not UTF-16 code unit", () => {
    expect(canonicalJson({ "\u{1F600}": 1, "\uFF5E": 2 })).toBe('{"\uFF5E":2,"\u{1F600}":1}');
  });

  it("normalizes strings and keys to NFC", () => {
    expect(canonicalJson({ "e\u0301": "e\u0301" })).toBe(canonicalJson({ "\u00e9": "\u00e9" }));
    expect(() => canonicalJson({ "e\u0301": 1, "\u00e9": 2 })).toThrow(/duplicate/);
  });

  it("writes shortest round-trip numbers and rejects what cannot round-trip", () => {
    expect(canonicalJson([1, 1.5, 0.1, 1e21, 100])).toBe("[1,1.5,0.1,1e+21,100]");
    expect(() => canonicalJson(-0)).toThrow();
    expect(() => canonicalJson(Number.NaN)).toThrow();
    expect(() => canonicalJson(Infinity)).toThrow();
    expect(() => canonicalJson("\ud800")).toThrow(/surrogate/);
    expect(() => canonicalJson({ f: undefined })).toThrow();
    expect(() => canonicalJson(new Date())).toThrow();
  });

  it("rejects duplicate keys, trailing text and non-JSON on read", () => {
    expect(() => parseStrictJson('{"a":1,"a":2}')).toThrow(/duplicate/);
    expect(() => parseStrictJson("{} x")).toThrow();
    expect(() => parseStrictJson("{'a':1}")).toThrow();
    expect(() => parseStrictJson("[1,]")).toThrow();
    expect(parseStrictJson("\ufeff[1]")).toEqual([1]);
  });

  it("keeps a __proto__ key as ordinary data", () => {
    const value = parseStrictJson('{"__proto__":{"x":1}}');
    expect(canonicalJson(value)).toBe('{"__proto__":{"x":1}}');
  });
});

describe("canonical code text", () => {
  it("makes CRLF, CR and LF, a BOM and a missing final newline hash alike", () => {
    const lf = toHex(sha256(normalizeCode(utf8("a\nb\n"))));
    for (const variant of ["a\r\nb\r\n", "a\rb\r", "\ufeffa\nb", "a\nb"]) {
      expect(toHex(sha256(normalizeCode(utf8(variant))))).toBe(lf);
    }
  });

  it("counts every other byte: trailing space, comments, blank lines", () => {
    const base = toHex(sha256(normalizeCode(utf8("a\n"))));
    for (const variant of ["a \n", "a\n\n", "a // x\n", "A\n"]) {
      expect(toHex(sha256(normalizeCode(utf8(variant))))).not.toBe(base);
    }
  });

  it("rejects invalid UTF-8", () => {
    expect(() => normalizeCode(new Uint8Array([0xff, 0xfe, 0x41]))).toThrow();
  });
});

describe("platform SHA-256", () => {
  it("matches the published test vector", () => {
    expect(toHex(sha256(utf8("abc")))).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
    expect(toHex(fromHex("00ff"))).toBe("00ff");
  });

  it("ends every tag with exactly one NUL byte", () => {
    const tag = tagBytes("an-alq/content/v1");
    expect(tag.at(-1)).toBe(0);
    expect(tag.length).toBe("an-alq/content/v1".length + 1);
  });
});

describe("derived hashes", () => {
  const input = {
    manifestPath: "clearance/manifests/golden.json",
    manifestCanonical: '{"card_id":"golden"}',
    dataFiles: [{ path: "d.json", json: { b: 2, a: 1 } }],
    waveformFiles: [
      { path: "w2.ts", normalized: utf8("two\n") },
      { path: "w1.ts", normalized: utf8("one\n") },
    ],
    metadata: { title: "Golden" },
  };

  it("is stable run to run and independent of file order", () => {
    const first = deriveHashes(input);
    expect(deriveHashes(input)).toEqual(first);
    expect(deriveHashes({ ...input, waveformFiles: [...input.waveformFiles].reverse() })).toEqual(
      first,
    );
  });

  it("matches the pinned golden vector (same on every OS)", () => {
    expect(deriveHashes(input)).toEqual(GOLDEN);
  });

  it("changes when the path, the data, the metadata or one byte of code changes", () => {
    const base = deriveHashes(input);
    const renamed = deriveHashes({
      ...input,
      waveformFiles: [{ path: "w3.ts", normalized: utf8("two\n") }, input.waveformFiles[1]!],
    });
    expect(renamed.waveform_code_hash).not.toBe(base.waveform_code_hash);
    const data = deriveHashes({ ...input, dataFiles: [{ path: "d.json", json: { b: 3, a: 1 } }] });
    expect(data.emitter_data_hash).not.toBe(base.emitter_data_hash);
    expect(data.content_hash).not.toBe(base.content_hash);
    const meta = deriveHashes({ ...input, metadata: { title: "Golden." } });
    expect(meta.metadata_hash).not.toBe(base.metadata_hash);
    expect(meta.waveform_code_hash).toBe(base.waveform_code_hash);
    const code = deriveHashes({
      ...input,
      waveformFiles: [{ path: "w2.ts", normalized: utf8("twp\n") }, input.waveformFiles[1]!],
    });
    expect(code.waveform_code_hash).not.toBe(base.waveform_code_hash);
  });
});

const GOLDEN = {
  emitter_data_hash: "5d2dfa794e22102b0b291785ccbd6543a36436a9fe7addf5fffedc6b6275c45f",
  waveform_code_hash: "d39bacc2373a75566f53d66b841669a00979094d4a5c78969044fb9374dc6e34",
  metadata_hash: "5f4636761dd67e64c9388e70d70fec2959dc23c59b67cb46b8d25fd1eeb99454",
  content_hash: "08bde19b60be98d6ef4493e428e1c3f23d9aca1550a6dcd6a21f8b85b2fd3e0f",
};
