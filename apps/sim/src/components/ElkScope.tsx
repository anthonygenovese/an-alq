// SPDX-License-Identifier: MIT
import { useEffect, useRef } from "react";
import { colorAt } from "../colormap.js";
import type { ElkFrame } from "../engine/elk-series.js";
import { ELK_BINS, ELK_ROWS, sampleElkRow, type SimBand } from "../engine/elk-paint.js";
import { canvasPixelSize } from "../gl/canvas-size.js";

const AXIS: readonly { band: SimBand; at: string }[] = [
  { band: "L", at: "11%" },
  { band: "S", at: "32%" },
  { band: "C", at: "52%" },
  { band: "X", at: "72%" },
  { band: "Q", at: "91%" },
];

export function ElkScope({
  frame,
  seed,
  revealed,
}: {
  frame: ElkFrame;
  seed: number;
  revealed: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const paints = frame.paints;
  const still = frame.stillRow;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let alive = true;
    const draw = () => {
      if (!alive) return;
      const size = canvasPixelSize(
        canvas.clientWidth,
        canvas.clientHeight,
        window.devicePixelRatio,
      );
      if (!size) return;
      canvas.width = size.width;
      canvas.height = size.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const image = ctx.createImageData(ELK_BINS, ELK_ROWS);
      for (let y = 0; y < ELK_ROWS; y += 1) {
        const sample = sampleElkRow({ paints, row: y, seed, bins: ELK_BINS });
        for (let x = 0; x < ELK_BINS; x += 1) {
          const [r, g, b] = colorAt(sample[x] ?? 0);
          const offset = (y * ELK_BINS + x) * 4;
          image.data[offset] = r;
          image.data[offset + 1] = g;
          image.data[offset + 2] = b;
          image.data[offset + 3] = 255;
        }
      }
      const mark = Math.max(0, Math.min(ELK_ROWS - 1, still));
      for (let x = 0; x < ELK_BINS; x += 1) {
        const offset = (mark * ELK_BINS + x) * 4;
        image.data[offset] = 240;
        image.data[offset + 1] = 180;
        image.data[offset + 2] = 90;
        image.data[offset + 3] = 255;
      }
      const plate = document.createElement("canvas");
      plate.width = ELK_BINS;
      plate.height = ELK_ROWS;
      plate.getContext("2d")?.putImageData(image, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(plate, 0, 0, size.width, size.height);
    };
    draw();
    const observer = new ResizeObserver(() => draw());
    observer.observe(canvas);
    return () => {
      alive = false;
      observer.disconnect();
    };
  }, [paints, seed, still]);

  return (
    <div className="elk-scope">
      <div className="scope">
        <div className="scope-plot">
          <canvas ref={canvasRef} className="elk-canvas" aria-hidden="true" />
        </div>
        <div className="elk-axis" aria-hidden="true">
          {AXIS.map((item) => (
            <span key={item.band} style={{ left: item.at }}>
              {item.band}
            </span>
          ))}
        </div>
      </div>
      <p className="caption">{frame.phase}</p>
      <div className="bearing" aria-label="Bearing strip, illustrative sim units">
        <span>Bearing</span>
        <div className="bearing-track">
          {frame.bearings.map((item) => (
            <i
              key={item.id}
              className={item.elk ? "is-elk" : "is-other"}
              style={{ left: `${item.bearing * 100}%` }}
              title={revealed ? item.label : "Unlabeled until review"}
            >
              {revealed ? <em>{item.label}</em> : null}
            </i>
          ))}
        </div>
      </div>
      <ElkPanes frame={frame} />
    </div>
  );
}

function ElkPanes({ frame }: { frame: ElkFrame }) {
  const { panes } = frame;
  const any =
    panes.range !== "off" ||
    panes.doppler !== "off" ||
    panes.angle !== "off" ||
    panes.contacts !== "off";
  if (!any) return null;
  return (
    <div className="elk-panes">
      {panes.range !== "off" ? <RangePane walk={panes.range === "walk"} /> : null}
      {panes.doppler !== "off" ? (
        <DopplerPane walk={panes.doppler === "walk"} quiet={panes.quietMask} />
      ) : null}
      {panes.angle !== "off" ? <AnglePane mode={panes.angle} /> : null}
      {panes.contacts !== "off" ? <ContactPane mode={panes.contacts} /> : null}
    </div>
  );
}

function RangePane({ walk }: { walk: boolean }) {
  return (
    <figure className="pane">
      <figcaption>Range pane · sim units</figcaption>
      <svg viewBox="0 0 160 64" role="img" aria-label="Range pane">
        <line className="pane-true" x1="8" y1="46" x2="150" y2="34" />
        {walk ? <line className="pane-false" x1="78" y1="40" x2="150" y2="14" /> : null}
      </svg>
    </figure>
  );
}

function DopplerPane({ walk, quiet }: { walk: boolean; quiet: boolean }) {
  return (
    <figure className="pane">
      <figcaption>Doppler pane · sim units{quiet ? " · quiet wash" : ""}</figcaption>
      <svg viewBox="0 0 160 64" role="img" aria-label="Doppler pane">
        <line className="pane-true" x1="8" y1="40" x2="150" y2="36" />
        {walk ? <line className="pane-false" x1="70" y1="38" x2="150" y2="16" /> : null}
      </svg>
    </figure>
  );
}

function AnglePane({ mode }: { mode: "steady" | "split" | "wobble" }) {
  const wobble = mode === "wobble" ? "M8 36 C 30 28, 50 44, 80 32 S 130 40, 150 30" : "";
  return (
    <figure className="pane">
      <figcaption>Angle pane · sim units</figcaption>
      <svg viewBox="0 0 160 64" role="img" aria-label="Angle pane">
        {mode === "wobble" ? (
          <path className="pane-true" d={wobble} />
        ) : (
          <line className="pane-true" x1="8" y1="40" x2="150" y2="40" />
        )}
        {mode === "split" ? <line className="pane-false" x1="72" y1="40" x2="150" y2="18" /> : null}
      </svg>
    </figure>
  );
}

function ContactPane({ mode }: { mode: "one" | "herd" | "canyon" }) {
  const ghosts = mode === "one" ? [] : mode === "herd" ? [18, 30, 44, 58, 70] : [22, 36, 50, 64];
  return (
    <figure className="pane">
      <figcaption>Contact picture · sim units</figcaption>
      <svg viewBox="0 0 160 64" role="img" aria-label="Contact picture">
        <circle className="pane-true" cx="78" cy="34" r="4" />
        {mode === "canyon" ? <circle className="pane-false" cx="128" cy="22" r="4" /> : null}
        {ghosts.map((x) => (
          <circle key={x} className="pane-ghost" cx={96 + x * 0.4} cy={18 + (x % 7)} r="2.5" />
        ))}
      </svg>
    </figure>
  );
}
