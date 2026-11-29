// SPDX-License-Identifier: MIT
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { generateRound, roundSeed } from "../src/engine/generator";
import { sampleRow, drawsFromRound } from "../src/engine/signature";
import { canvasPixelSize, MAX_CANVAS_PIXELS } from "../src/gl/canvas-size";
import { PASS_ROWS, Spectrogram } from "../src/gl/Spectrogram";

type Listener = (event: Event) => void;

function fakeGl() {
  const calls: Record<string, number> = {};
  let lost = false;
  const count = (name: string) => {
    calls[name] = (calls[name] ?? 0) + 1;
  };
  const gl: Record<string, unknown> = {
    TEXTURE_2D: 1,
    RGBA: 2,
    UNSIGNED_BYTE: 3,
    VERTEX_SHADER: 4,
    FRAGMENT_SHADER: 5,
    ARRAY_BUFFER: 6,
    STATIC_DRAW: 7,
    TEXTURE_MIN_FILTER: 8,
    TEXTURE_MAG_FILTER: 9,
    TEXTURE_WRAP_S: 10,
    TEXTURE_WRAP_T: 11,
    CLAMP_TO_EDGE: 12,
    LINEAR: 13,
    UNPACK_ALIGNMENT: 14,
    TRIANGLE_STRIP: 15,
    COMPILE_STATUS: 16,
    LINK_STATUS: 17,
    FLOAT: 18,
    isContextLost: () => lost,
    getExtension: () => ({ loseContext: () => count("loseContext") }),
    createShader: () => (lost ? null : {}),
    createProgram: () => (lost ? null : {}),
    createBuffer: () => (lost ? null : {}),
    createTexture: () => (lost ? null : {}),
    getShaderParameter: () => true,
    getProgramParameter: () => true,
    getUniformLocation: () => ({}),
  };
  for (const name of [
    "shaderSource",
    "compileShader",
    "attachShader",
    "linkProgram",
    "deleteShader",
    "deleteProgram",
    "deleteBuffer",
    "deleteTexture",
    "bindBuffer",
    "bufferData",
    "bindTexture",
    "texParameteri",
    "pixelStorei",
    "useProgram",
    "enableVertexAttribArray",
    "vertexAttribPointer",
    "texImage2D",
    "texSubImage2D",
    "uniform1f",
    "drawArrays",
    "viewport",
  ]) {
    gl[name] = () => count(name);
  }
  return {
    gl,
    calls,
    setLost(value: boolean) {
      lost = value;
    },
  };
}

function fakeCanvas(gl: unknown) {
  const listeners = new Map<string, Set<Listener>>();
  let width = 300;
  let height = 150;
  let sizeWrites = 0;
  let getContextCalls = 0;
  const canvas = {
    clientWidth: 344,
    clientHeight: 390,
    isConnected: true,
    get width() {
      return width;
    },
    set width(value: number) {
      sizeWrites += 1;
      width = value;
    },
    get height() {
      return height;
    },
    set height(value: number) {
      sizeWrites += 1;
      height = value;
    },
    getContext: (type: string) => {
      getContextCalls += 1;
      return type === "webgl2" ? gl : null;
    },
    addEventListener: (type: string, listener: Listener) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)?.add(listener);
    },
    removeEventListener: (type: string, listener: Listener) => {
      listeners.get(type)?.delete(listener);
    },
    fire(type: string) {
      const event = { preventDefault: () => undefined } as unknown as Event;
      for (const listener of listeners.get(type) ?? []) listener(event);
    },
    listenerCount: () => [...listeners.values()].reduce((sum, set) => sum + set.size, 0),
    stats: () => ({ sizeWrites, getContextCalls }),
  };
  return canvas;
}

const frames: Array<(now: number) => void> = [];
const globals = globalThis as Record<string, unknown>;

beforeEach(() => {
  frames.length = 0;
  globals.window = {
    devicePixelRatio: 3,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    setTimeout: () => 1,
    clearTimeout: () => undefined,
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  };
  globals.requestAnimationFrame = (callback: (now: number) => void) => frames.push(callback);
  globals.cancelAnimationFrame = () => undefined;
});

afterEach(() => {
  delete globals.window;
  delete globals.requestAnimationFrame;
  delete globals.cancelAnimationFrame;
});

const roundA = generateRound({ seed: roundSeed(0x6011ee81, 0, "recruit"), difficulty: "recruit" });
const roundB = generateRound({ seed: roundSeed(0x6011ee81, 1, "recruit"), difficulty: "recruit" });

describe("seeded traces", () => {
  it("builds a non-empty trace for session seed 6011EE81 on the first call", () => {
    for (const seed of [0x6011ee81, 0xffffffff, 0x80000001]) {
      const round = generateRound({ seed: roundSeed(seed, 0, "recruit"), difficulty: "recruit" });
      const row = sampleRow({
        bins: round.display.bins,
        noiseFloor: round.noiseFloor,
        seed: round.seed ^ 0x51ed,
        rowIndex: 0,
        draws: drawsFromRound(round),
      });
      expect(row.length).toBe(round.display.bins);
      expect(row.some((value) => value > 0)).toBe(true);
      expect(row.every((value) => Number.isFinite(value))).toBe(true);
    }
  });
});

describe("canvas pixel cap", () => {
  it("keeps the backing store under the iOS-safe budget", () => {
    const size = canvasPixelSize(2400, 1800, 2);
    expect(size).not.toBeNull();
    if (!size) return;
    expect(size.width * size.height).toBeLessThanOrEqual(MAX_CANVAS_PIXELS);
  });
});

describe("Spectrogram", () => {
  it("swaps rounds without a new context, a resize, or a blank frame", () => {
    const fake = fakeGl();
    const canvas = fakeCanvas(fake.gl);
    const scope = new Spectrogram(canvas as unknown as HTMLCanvasElement);
    scope.setRound(roundA);
    const before = { ...canvas.stats(), draws: fake.calls.drawArrays ?? 0 };
    scope.setRound(roundB);
    expect(canvas.stats()).toEqual({
      sizeWrites: before.sizeWrites,
      getContextCalls: before.getContextCalls,
    });
    expect(fake.calls.drawArrays).toBe(before.draws + 1);
    scope.destroy();
  });

  it("coalesces a resize burst into one backing-store change and repaints it", () => {
    const fake = fakeGl();
    const canvas = fakeCanvas(fake.gl);
    const scope = new Spectrogram(canvas as unknown as HTMLCanvasElement);
    scope.setRound(roundA);
    const writes = canvas.stats().sizeWrites;
    const draws = fake.calls.drawArrays ?? 0;
    const scheduled = frames.length;
    for (let i = 0; i < 10; i += 1) {
      (scope as unknown as { scheduleResize: () => void }).scheduleResize();
    }
    expect(frames.length).toBe(scheduled + 1);
    canvas.clientHeight = 360;
    frames[frames.length - 1]?.(16);
    expect(canvas.stats().sizeWrites).toBe(writes + 2);
    expect(fake.calls.drawArrays).toBe(draws + 1);
    scope.destroy();
  });

  it("repaints from the retained ring after the WebGL context is restored", () => {
    const fake = fakeGl();
    const canvas = fakeCanvas(fake.gl);
    const scope = new Spectrogram(canvas as unknown as HTMLCanvasElement);
    scope.setRound(roundA);
    fake.setLost(true);
    canvas.fire("webglcontextlost");
    const draws = fake.calls.drawArrays ?? 0;
    scope.setRound(roundB);
    expect(fake.calls.drawArrays ?? 0).toBe(draws);
    const getContextCalls = canvas.stats().getContextCalls;
    fake.setLost(false);
    const uploads = fake.calls.texImage2D ?? 0;
    canvas.fire("webglcontextrestored");
    expect(fake.calls.texImage2D).toBe(uploads + 1);
    expect(fake.calls.drawArrays).toBe(draws + 1);
    expect(canvas.stats().getContextCalls).toBe(getContextCalls);
    scope.destroy();
    expect(canvas.listenerCount()).toBe(0);
  });

  it("releases the context on a real unmount but not on a Strict Mode re-run", () => {
    const fake = fakeGl();
    const canvas = fakeCanvas(fake.gl);
    new Spectrogram(canvas as unknown as HTMLCanvasElement).destroy();
    expect(fake.calls.loseContext ?? 0).toBe(0);
    canvas.isConnected = false;
    new Spectrogram(canvas as unknown as HTMLCanvasElement).destroy();
    expect(fake.calls.loseContext).toBe(1);
  });

  it("once mode plays one pass, then stops scheduling frames and keeps the last frame", () => {
    const fake = fakeGl();
    const canvas = fakeCanvas(fake.gl);
    const scope = new Spectrogram(canvas as unknown as HTMLCanvasElement);
    scope.setRound(roundA);
    const activity: boolean[] = [];
    scope.setActivityListener((running) => activity.push(running));
    scope.setMode("once");
    expect(scope.isAnimating()).toBe(true);
    let now = 0;
    let ticks = 0;
    while (frames.length && ticks < PASS_ROWS * 3) {
      const frame = frames.shift();
      now += 17;
      frame?.(now);
      ticks += 1;
    }
    expect(scope.isAnimating()).toBe(false);
    expect(frames.length).toBe(0);
    expect(activity).toEqual([true, false]);
    const uploads = fake.calls.texSubImage2D ?? 0;
    expect(uploads).toBeGreaterThanOrEqual(PASS_ROWS);
    // Idle: nothing more is drawn or scheduled, but a resize still repaints the kept frame.
    const draws = fake.calls.drawArrays ?? 0;
    canvas.clientHeight = 300;
    (scope as unknown as { resize: () => void }).resize();
    expect(fake.calls.drawArrays).toBe(draws + 1);
    expect(fake.calls.texSubImage2D).toBe(uploads);
    expect(frames.length).toBe(0);
    scope.destroy();
  });

  it("user-driven modes show a still frame and only animate on play()", () => {
    for (const mode of ["start", "inview", "hold"] as const) {
      frames.length = 0;
      const fake = fakeGl();
      const canvas = fakeCanvas(fake.gl);
      const scope = new Spectrogram(canvas as unknown as HTMLCanvasElement);
      scope.setRound(roundA);
      scope.setMode(mode);
      expect(scope.isAnimating()).toBe(false);
      expect(frames.length).toBe(0);
      scope.setRound(roundB);
      expect(scope.isAnimating()).toBe(false);
      scope.play(mode === "hold" ? Number.POSITIVE_INFINITY : undefined);
      expect(scope.isAnimating()).toBe(true);
      // A round change mid-pass keeps playing with the new data.
      scope.setRound(roundA);
      expect(scope.isAnimating()).toBe(true);
      scope.stop();
      expect(scope.isAnimating()).toBe(false);
      scope.destroy();
    }
  });

  it("loop mode keeps scheduling frames and ignores play()", () => {
    const fake = fakeGl();
    const canvas = fakeCanvas(fake.gl);
    const scope = new Spectrogram(canvas as unknown as HTMLCanvasElement);
    scope.setRound(roundA);
    scope.setMode("loop");
    let now = 0;
    for (let i = 0; i < PASS_ROWS * 2; i += 1) {
      const frame = frames.shift();
      now += 17;
      frame?.(now);
    }
    expect(scope.isAnimating()).toBe(true);
    expect(frames.length).toBe(1);
    scope.destroy();
  });

  it("a context restore after a finished pass repaints the kept frame without restarting", () => {
    const fake = fakeGl();
    const canvas = fakeCanvas(fake.gl);
    const scope = new Spectrogram(canvas as unknown as HTMLCanvasElement);
    scope.setRound(roundA);
    scope.setMode("once");
    let now = 0;
    while (frames.length) {
      now += 17;
      frames.shift()?.(now);
    }
    fake.setLost(true);
    canvas.fire("webglcontextlost");
    fake.setLost(false);
    const draws = fake.calls.drawArrays ?? 0;
    canvas.fire("webglcontextrestored");
    expect(fake.calls.drawArrays).toBe(draws + 1);
    expect(scope.isAnimating()).toBe(false);
    expect(frames.length).toBe(0);
    scope.destroy();
  });
});
