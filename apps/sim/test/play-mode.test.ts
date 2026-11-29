// SPDX-License-Identifier: MIT
import { describe, expect, it } from "vitest";
import { parseWaterfallMode, resolveWaterfallMode, WATERFALL_MODES } from "../src/gl/play-mode";

describe("waterfall play mode", () => {
  it("parses every mode, case-insensitively, and the trigger alias", () => {
    for (const mode of WATERFALL_MODES) expect(parseWaterfallMode(mode)).toBe(mode);
    expect(parseWaterfallMode(" ONCE ")).toBe("once");
    expect(parseWaterfallMode("trigger")).toBe("start");
    expect(parseWaterfallMode("forever")).toBeNull();
    expect(parseWaterfallMode("")).toBeNull();
    expect(parseWaterfallMode(null)).toBeNull();
  });

  it("defaults to loop, so users see no change", () => {
    expect(resolveWaterfallMode({})).toEqual({ mode: "loop", source: "default" });
  });

  it("prefers the URL over storage and persists the URL choice", () => {
    expect(resolveWaterfallMode({ param: "hold", stored: "once" })).toEqual({
      mode: "hold",
      source: "param",
      persist: "hold",
    });
    expect(resolveWaterfallMode({ stored: "inview" })).toEqual({
      mode: "inview",
      source: "stored",
    });
  });

  it("ignores junk and clears storage on reset", () => {
    expect(resolveWaterfallMode({ param: "nope", stored: "start" }).mode).toBe("start");
    expect(resolveWaterfallMode({ param: "reset", stored: "start" })).toEqual({
      mode: "loop",
      source: "default",
      persist: null,
    });
  });

  it("plays once under reduced motion unless a mode was chosen", () => {
    expect(resolveWaterfallMode({ reducedMotion: true })).toEqual({
      mode: "once",
      source: "reduced-motion",
    });
    expect(resolveWaterfallMode({ reducedMotion: true, param: "loop" }).mode).toBe("loop");
  });
});
