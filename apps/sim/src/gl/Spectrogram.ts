// SPDX-License-Identifier: MIT
import { drawsFromRound, sampleRow } from "../engine/signature.js";
import type { SignatureDraw, TrainingRound } from "../engine/types.js";
import { colorAt } from "../colormap.js";
import { bindCanvasResize, canvasPixelSize } from "./canvas-size.js";
import type { WaterfallPlayMode } from "./play-mode.js";

const ROWS = 256;
/** One pass scrolls the full height of the ring once. */
export const PASS_ROWS = ROWS;

const VERT = `#version 300 es
layout(location = 0) in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = vec2(aPos.x * 0.5 + 0.5, aPos.y * 0.5 + 0.5);
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FRAG = `#version 300 es
precision highp float;
uniform sampler2D uTex;
uniform float uNewest;
uniform float uRows;
in vec2 vUv;
out vec4 frag;
void main() {
  float row = mod(uNewest - (1.0 - vUv.y) * (uRows - 1.0), uRows);
  frag = texture(uTex, vec2(vUv.x, (row + 0.5) / uRows));
}`;

/**
 * Scrolling spectrogram. One RGBA row is uploaded per frame into a ring
 * texture and a fullscreen triangle-strip samples it. React does not
 * participate in the frame loop.
 */
export class Spectrogram {
  private readonly canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext | null = null;
  private ctx2d: CanvasRenderingContext2D | null = null;
  private image: ImageData | null = null;
  private offscreen: HTMLCanvasElement | null = null;
  private offctx: CanvasRenderingContext2D | null = null;
  private program: WebGLProgram | null = null;
  private texture: WebGLTexture | null = null;
  private buffer: WebGLBuffer | null = null;
  private newestLoc: WebGLUniformLocation | null = null;
  private rowsLoc: WebGLUniformLocation | null = null;
  private sample = new Float32Array(0);
  private rgba = new Uint8Array(0);
  /** CPU copy of the whole ring, so a resize, theme flip, or context restore redraws at once. */
  private ring = new Uint8ClampedArray(0);
  private draws: SignatureDraw[] = [];
  private noiseFloor = 0.1;
  private seed = 1;
  private bins = 512;
  private head = 0;
  private rowIndex = 0;
  private raf = 0;
  private last = 0;
  private acc = 0;
  private paused = false;
  private reduced = false;
  private running = false;
  private destroyed = false;
  private unbindResize: (() => void) | null = null;
  private motion: MediaQueryList | null = null;
  private motionLegacy = false;
  private themeObserver: MutationObserver | null = null;
  private retryTimer = 0;
  private retries = 0;
  private resizeRaf = 0;
  private lost = false;
  private loseExt: { loseContext: () => void } | null = null;
  private mode: WaterfallPlayMode = "loop";
  /** Rows left to scroll before the frame loop stops. Infinity in loop mode. */
  private budget = Number.POSITIVE_INFINITY;
  private onActivity: ((animating: boolean) => void) | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.onMotion = this.onMotion.bind(this);
    this.onContextLost = this.onContextLost.bind(this);
    this.onContextRestored = this.onContextRestored.bind(this);
    this.scheduleResize = this.scheduleResize.bind(this);
    this.resize = this.resize.bind(this);
    this.attachContext();
    this.attachResize();
    this.attachMotion();
    this.attachTheme();
    this.resize();
  }

  setRound(round: TrainingRound): void {
    this.bins = round.display.bins;
    this.noiseFloor = round.noiseFloor;
    this.seed = round.seed ^ 0x51ed;
    this.draws = drawsFromRound(round);
    this.sample = new Float32Array(this.bins);
    this.rgba = new Uint8Array(this.bins * 4);
    this.ring = new Uint8ClampedArray(this.bins * ROWS * 4);
    this.head = 0;
    this.rowIndex = 0;
    this.acc = 0;
    if (this.gl && this.texture && !this.lost) {
      this.gl.bindTexture(this.gl.TEXTURE_2D, this.texture);
      this.gl.texImage2D(
        this.gl.TEXTURE_2D,
        0,
        this.gl.RGBA,
        this.bins,
        ROWS,
        0,
        this.gl.RGBA,
        this.gl.UNSIGNED_BYTE,
        null,
      );
    }
    if (this.ctx2d) this.prepare2d();
    for (let i = 0; i < ROWS; i += 1) this.pushRow();
    this.draw();
    // A new round replays one pass in once mode. In the user-driven modes a pass (or a hold)
    // already under way carries on with the new data; otherwise the new round is a still frame
    // until the user plays it. Either way the canvas always shows a full frame, never a blank.
    if (this.mode === "once") this.play();
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  /**
   * loop scrolls forever (today's behavior); once plays one pass now; the user-driven modes
   * (start, inview, hold) stop on a still frame until play() is called.
   */
  setMode(mode: WaterfallPlayMode): void {
    this.mode = mode;
    if (mode === "loop") {
      this.budget = Number.POSITIVE_INFINITY;
      this.start();
    } else if (mode === "once") {
      this.play();
    } else {
      this.stop();
    }
  }

  getMode(): WaterfallPlayMode {
    return this.mode;
  }

  /**
   * Scroll `rows` more rows, then stop and keep the last frame. One pass by default; hold mode
   * passes Infinity and calls stop() on release. Loop mode is already playing.
   */
  play(rows: number = PASS_ROWS): void {
    if (this.destroyed || this.mode === "loop") return;
    this.budget = rows > 0 ? rows : 0;
    this.start();
  }

  /**
   * Stop the frame loop. The last frame stays on screen: the canvas is never cleared, and a
   * resize, theme flip or context restore repaints it from the retained ring.
   */
  stop(): void {
    if (this.mode !== "loop") this.budget = 0;
    if (!this.running) return;
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.onActivity?.(false);
  }

  /** True while a requestAnimationFrame loop is scheduled. */
  isAnimating(): boolean {
    return this.running;
  }

  /** Called with true when the frame loop starts and false when it stops. */
  setActivityListener(listener: ((animating: boolean) => void) | null): void {
    this.onActivity = listener;
  }

  start(): void {
    if (this.running || this.destroyed || this.budget <= 0) return;
    this.running = true;
    this.onActivity?.(true);
    this.last = performance.now();
    const loop = (now: number) => {
      if (!this.running || this.destroyed) return;
      const step = this.reduced ? 100 : 1000 / 60;
      this.acc += now - this.last;
      this.last = now;
      if (!this.paused && this.acc >= step) {
        this.acc = Math.min(this.acc - step, step);
        this.pushRow();
        this.draw();
        if (Number.isFinite(this.budget)) this.budget -= 1;
      }
      if (this.budget <= 0) {
        // Pass done: freeze on the last frame and schedule nothing more.
        this.stop();
        return;
      }
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  destroy(): void {
    this.destroyed = true;
    this.onActivity = null;
    this.running = false;
    cancelAnimationFrame(this.raf);
    cancelAnimationFrame(this.resizeRaf);
    this.resizeRaf = 0;
    window.clearTimeout(this.retryTimer);
    this.unbindResize?.();
    this.unbindResize = null;
    this.detachMotion();
    this.themeObserver?.disconnect();
    this.themeObserver = null;
    this.canvas.removeEventListener("webglcontextlost", this.onContextLost);
    this.canvas.removeEventListener("webglcontextrestored", this.onContextRestored);
    this.releaseGl();
    // A real unmount detaches the canvas before passive cleanup runs. Give the
    // context back now instead of waiting for GC, so route changes do not pile
    // up live WebGL contexts. A Strict Mode re-run keeps the canvas attached
    // and reuses the same context, so leave it alone then.
    if (!this.canvas.isConnected) this.loseExt?.loseContext();
    this.loseExt = null;
  }

  private attachContext(): void {
    try {
      const gl = this.canvas.getContext("webgl2", {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: "high-performance",
        desynchronized: true,
        preserveDrawingBuffer: false,
      });
      if (gl) {
        this.canvas.addEventListener("webglcontextlost", this.onContextLost);
        this.canvas.addEventListener("webglcontextrestored", this.onContextRestored);
        this.loseExt = gl.getExtension("WEBGL_lose_context");
        if (gl.isContextLost()) {
          // Handed a context that is already lost. Wait for webglcontextrestored.
          this.gl = gl;
          this.lost = true;
          return;
        }
        if (this.initGl(gl)) {
          this.gl = gl;
          return;
        }
        this.canvas.removeEventListener("webglcontextlost", this.onContextLost);
        this.canvas.removeEventListener("webglcontextrestored", this.onContextRestored);
        this.loseExt = null;
      }
    } catch {
      this.gl = null;
    }
    this.attach2d();
  }

  private attach2d(): void {
    if (this.ctx2d) return;
    try {
      this.ctx2d = this.canvas.getContext("2d", { alpha: false });
    } catch {
      this.ctx2d = null;
    }
    if (!this.ctx2d || this.bins < 1) return;
    this.prepare2d();
  }

  /** 2D path. The ImageData shares the ring's buffer, so pushRow fills both. */
  private prepare2d(): void {
    if (!this.offscreen || this.offscreen.width !== this.bins) {
      this.offscreen = document.createElement("canvas");
      this.offscreen.width = this.bins;
      this.offscreen.height = ROWS;
      this.offctx = this.offscreen.getContext("2d", { alpha: false });
    }
    if (this.ring.length !== this.bins * ROWS * 4) {
      this.ring = new Uint8ClampedArray(this.bins * ROWS * 4);
    }
    this.image = this.bins > 0 ? new ImageData(this.ring, this.bins, ROWS) : null;
  }

  /**
   * A canvas that already holds a WebGL context can never hand out a 2D one,
   * so falling back to 2D here only ever produced a blank canvas. Keep the
   * context, stop drawing, and rebuild on webglcontextrestored.
   */
  private onContextLost(event: Event): void {
    event.preventDefault();
    this.lost = true;
    this.program = null;
    this.texture = null;
    this.buffer = null;
  }

  private onContextRestored(): void {
    const gl = this.gl;
    if (!gl || this.destroyed) return;
    this.lost = false;
    if (!this.initGl(gl)) return;
    this.uploadRing();
    this.retries = 0;
    this.resize();
  }

  /** Re-upload every retained row, for a restored context. */
  private uploadRing(): void {
    const gl = this.gl;
    if (!gl || !this.texture || this.lost || this.bins < 1) return;
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      this.bins,
      ROWS,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array(this.ring.buffer, this.ring.byteOffset, this.ring.byteLength),
    );
  }

  private releaseGl(): void {
    const gl = this.gl;
    this.gl = null;
    if (!gl) return;
    if (!this.lost && !gl.isContextLost()) {
      if (this.texture) gl.deleteTexture(this.texture);
      if (this.buffer) gl.deleteBuffer(this.buffer);
      if (this.program) gl.deleteProgram(this.program);
    }
    this.texture = null;
    this.buffer = null;
    this.program = null;
  }

  private attachResize(): void {
    const visual =
      typeof window !== "undefined" &&
      window.visualViewport &&
      typeof window.visualViewport.addEventListener === "function"
        ? window.visualViewport
        : null;
    this.unbindResize = bindCanvasResize(this.canvas, this.scheduleResize, {
      ResizeObserver:
        typeof ResizeObserver === "function"
          ? (ResizeObserver as unknown as new (callback: () => void) => {
              observe: (target: unknown) => void;
              disconnect: () => void;
            })
          : undefined,
      windowTarget: typeof window === "undefined" ? null : window,
      visualViewport: visual,
    });
  }

  private attachMotion(): void {
    try {
      if (typeof window.matchMedia !== "function") return;
      this.motion = window.matchMedia("(prefers-reduced-motion: reduce)");
      this.reduced = this.motion.matches;
      if (typeof this.motion.addEventListener === "function") {
        this.motion.addEventListener("change", this.onMotion);
        return;
      }
      const legacy = this.motion as MediaQueryList & {
        addListener?: (listener: (event: MediaQueryListEvent) => void) => void;
      };
      if (typeof legacy.addListener === "function") {
        this.motionLegacy = true;
        legacy.addListener(this.onMotion);
      }
    } catch {
      this.reduced = false;
      this.motion = null;
    }
  }

  private detachMotion(): void {
    if (!this.motion) return;
    if (this.motionLegacy) {
      const legacy = this.motion as MediaQueryList & {
        removeListener?: (listener: (event: MediaQueryListEvent) => void) => void;
      };
      legacy.removeListener?.(this.onMotion);
    } else {
      this.motion.removeEventListener("change", this.onMotion);
    }
    this.motion = null;
  }

  private attachTheme(): void {
    if (typeof MutationObserver !== "function" || typeof document === "undefined") return;
    this.themeObserver = new MutationObserver(() => {
      this.retries = 0;
      this.resize();
      this.draw();
    });
    this.themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
  }

  private onMotion(event: MediaQueryListEvent): void {
    this.reduced = event.matches;
  }

  private initGl(gl: WebGL2RenderingContext): boolean {
    const program = link(gl, VERT, FRAG);
    if (!program) return false;
    const buffer = gl.createBuffer();
    const texture = gl.createTexture();
    if (!buffer || !texture) return false;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.useProgram(program);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.program = program;
    this.buffer = buffer;
    this.texture = texture;
    this.newestLoc = gl.getUniformLocation(program, "uNewest");
    this.rowsLoc = gl.getUniformLocation(program, "uRows");
    return true;
  }

  private pushRow(): void {
    if (this.sample.length !== this.bins) return;
    sampleRow(
      {
        bins: this.bins,
        noiseFloor: this.noiseFloor,
        seed: this.seed,
        rowIndex: this.rowIndex,
        draws: this.draws,
      },
      this.sample,
    );
    for (let x = 0; x < this.bins; x += 1) {
      const [r, g, b] = colorAt(this.sample[x] ?? 0);
      const offset = x * 4;
      this.rgba[offset] = r;
      this.rgba[offset + 1] = g;
      this.rgba[offset + 2] = b;
      this.rgba[offset + 3] = 255;
    }
    if (this.ring.length === this.bins * ROWS * 4) {
      this.ring.set(this.rgba, this.head * this.bins * 4);
    }
    const gl = this.gl;
    if (gl && this.texture && !this.lost) {
      gl.bindTexture(gl.TEXTURE_2D, this.texture);
      gl.texSubImage2D(
        gl.TEXTURE_2D,
        0,
        0,
        this.head,
        this.bins,
        1,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        this.rgba,
      );
    }
    this.head = (this.head + 1) % ROWS;
    this.rowIndex += 1;
  }

  private draw(): void {
    const newest = (this.head - 1 + ROWS) % ROWS;
    const gl = this.gl;
    if (gl) {
      if (this.lost || !this.program || !this.texture) return;
      gl.useProgram(this.program);
      gl.bindTexture(gl.TEXTURE_2D, this.texture);
      if (this.newestLoc) gl.uniform1f(this.newestLoc, newest);
      if (this.rowsLoc) gl.uniform1f(this.rowsLoc, ROWS);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      return;
    }
    const ctx = this.ctx2d;
    const image = this.image;
    if (!ctx || !image || !this.offctx || !this.offscreen) return;
    this.offctx.putImageData(image, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.offscreen, 0, 0, this.canvas.width, this.canvas.height);
  }

  /**
   * iOS in-app browsers fire resize, visualViewport, and ResizeObserver in
   * bursts. Coalesce them to one resize per frame. Until then the old bitmap
   * is only stretched, never cleared.
   */
  private scheduleResize(): void {
    if (this.resizeRaf || this.destroyed) return;
    this.resizeRaf = requestAnimationFrame(() => {
      this.resizeRaf = 0;
      if (!this.destroyed) this.resize();
    });
  }

  private resize(): void {
    const size = canvasPixelSize(
      this.canvas.clientWidth,
      this.canvas.clientHeight,
      typeof window === "undefined" ? undefined : window.devicePixelRatio,
    );
    if (!size) {
      this.armRetry();
      return;
    }
    this.retries = 0;
    if (this.canvas.width !== size.width || this.canvas.height !== size.height) {
      this.canvas.width = size.width;
      this.canvas.height = size.height;
    }
    if (this.gl && !this.lost) this.gl.viewport(0, 0, size.width, size.height);
    // Setting width or height clears the bitmap. Repaint from the ring in the same task.
    this.draw();
  }

  private armRetry(): void {
    if (this.retryTimer || this.destroyed || this.retries > 120) return;
    this.retries += 1;
    this.retryTimer = window.setTimeout(() => {
      this.retryTimer = 0;
      if (!this.destroyed) this.resize();
    }, 50);
  }
}

function link(gl: WebGL2RenderingContext, vert: string, frag: string): WebGLProgram | null {
  const vs = compile(gl, gl.VERTEX_SHADER, vert);
  const fs = compile(gl, gl.FRAGMENT_SHADER, frag);
  if (!vs || !fs) return null;
  const program = gl.createProgram();
  if (!program) return null;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  return program;
}

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}
