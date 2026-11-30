// SPDX-License-Identifier: MIT
import { WATCH_BOTS, type WatchBotId, type WatchCard } from "../lib/watch/data";
import type { CircleEntry } from "../lib/time-decay";

const SIZE = 220;
const C = SIZE / 2;
const R = 96;

function hash(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i += 1) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967295;
}

/**
 * The shared decaying circle. Each bot owns a slice; each card is a dot that starts near the
 * centre and drifts to the rim as its window runs out, fading on the same curve as its card.
 * Dots move with transform and fade with opacity only.
 */
export function DecayCircle({
  entries,
  focus,
  caption,
}: {
  entries: CircleEntry<WatchCard>[];
  focus: WatchBotId | "all";
  caption: string;
}) {
  const slice = (2 * Math.PI) / WATCH_BOTS.length;
  return (
    <figure className="decay-circle">
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={caption}>
        <circle className="decay-circle-rim" cx={C} cy={C} r={R} />
        <circle className="decay-circle-ring" cx={C} cy={C} r={R * 0.66} />
        <circle className="decay-circle-ring" cx={C} cy={C} r={R * 0.33} />
        {WATCH_BOTS.map((bot, index) => {
          const angle = index * slice - Math.PI / 2;
          return (
            <line
              key={bot.id}
              className="decay-circle-spoke"
              x1={C}
              y1={C}
              x2={C + R * Math.cos(angle)}
              y2={C + R * Math.sin(angle)}
            />
          );
        })}
        {entries.map(({ item, decay }) => {
          const index = WATCH_BOTS.findIndex((bot) => bot.id === item.bot);
          const angle = index * slice - Math.PI / 2 + slice * (0.15 + 0.7 * hash(item.id));
          const radius = 10 + (R - 14) * (1 - decay.remaining);
          const x = radius * Math.cos(angle);
          const y = radius * Math.sin(angle);
          const dim = focus !== "all" && focus !== item.bot;
          return (
            <circle
              key={item.id}
              className={`decay-dot bot-${item.bot}`}
              cx={C}
              cy={C}
              r={4}
              style={{
                transform: `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)`,
                opacity: dim ? decay.opacity * 0.25 : decay.opacity,
              }}
            />
          );
        })}
        <text className="decay-circle-count" x={C} y={C + 5} textAnchor="middle">
          {entries.length}
        </text>
      </svg>
      <figcaption>{caption}</figcaption>
    </figure>
  );
}
