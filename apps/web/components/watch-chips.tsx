// SPDX-License-Identifier: MIT
"use client";

import { useEffect, useState } from "react";
import { WATCH_BOTS, isLocked, isWatchBotId, type WatchBotId } from "../lib/watch/bots";
import { LockIcon } from "./watch-card";

export type BotFilter = WatchBotId | "all";

/** Source filter kept in ?bot= so each source view has its own link. No router re-render. */
export function useBotFilter(): [BotFilter, (next: BotFilter) => void] {
  const [filter, setFilter] = useState<BotFilter>("all");
  useEffect(() => {
    const value = new URLSearchParams(window.location.search).get("bot");
    if (isWatchBotId(value)) setFilter(value);
  }, []);
  const update = (next: BotFilter) => {
    setFilter(next);
    const url = new URL(window.location.href);
    if (next === "all") url.searchParams.delete("bot");
    else url.searchParams.set("bot", next);
    window.history.replaceState(window.history.state, "", url);
  };
  return [filter, update];
}

export function WatchChips({
  value,
  onChange,
  counts,
}: {
  value: BotFilter;
  onChange: (next: BotFilter) => void;
  counts: Record<BotFilter, number>;
}) {
  const options: { id: BotFilter; label: string }[] = [
    { id: "all", label: "All" },
    ...WATCH_BOTS.map((bot) => ({ id: bot.id, label: bot.chip })),
  ];
  return (
    <div className="watch-chips" role="group" aria-label="Sources">
      {options.map((option) => {
        const locked = option.id !== "all" && isLocked(option.id);
        return (
          <button
            key={option.id}
            type="button"
            className={`watch-chip${option.id !== "all" ? ` bot-${option.id}` : ""}${
              locked ? " is-locked" : ""
            }`}
            aria-pressed={value === option.id}
            aria-label={locked ? `${option.label} (restricted)` : undefined}
            onClick={() => onChange(option.id)}
          >
            {option.label}
            <span className="watch-chip-count">
              {locked ? <LockIcon /> : (counts[option.id] ?? 0)}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function countByBot<T extends { bot: WatchBotId }>(
  items: readonly T[],
): Record<BotFilter, number> {
  const counts = { all: items.length } as Record<BotFilter, number>;
  for (const bot of WATCH_BOTS) counts[bot.id] = 0;
  for (const item of items) counts[item.bot] += 1;
  return counts;
}
