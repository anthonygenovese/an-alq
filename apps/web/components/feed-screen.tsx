// SPDX-License-Identifier: MIT
"use client";

import type { WatchCard } from "../lib/watch/bots";
import { DECAY_CONFIG, decayAt, windowMs } from "../lib/time-decay";
import { useDecayClock } from "./use-time-decay";
import { ViewBanner } from "./view-banner";
import { WatchCardView } from "./watch-card";
import { WatchChips, countByBot, useBotFilter } from "./watch-chips";
import "./watch.css";

/**
 * FEED, archive view: every card from every bot. The decaying ring is shown (same module,
 * same curve, base window) but cards never fade or drop here.
 */
export function FeedScreen({
  cards,
  ownerHref = null,
  ownerMode = false,
}: {
  cards: readonly WatchCard[];
  ownerHref?: string | null;
  ownerMode?: boolean;
}) {
  const [filter, setFilter] = useBotFilter();
  const now = useDecayClock();
  const shown = filter === "all" ? cards : cards.filter((card) => card.bot === filter);
  const base = windowMs(DECAY_CONFIG.WINDOW_HOURS);
  return (
    <main className="watch feed">
      <header className="watch-top">
        <div>
          <p className="eyebrow">Feed</p>
          <h1>Watch archive</h1>
        </div>
        <a className="watch-rss" href="/feed.xml">
          RSS
        </a>
      </header>
      <ViewBanner ownerMode={ownerMode} ownerHref={ownerHref} publicHref="/feed" />
      <p className="watch-note">
        Every briefing card, newest first, with its sources. The ring shows how much of RELAY&apos;s{" "}
        {DECAY_CONFIG.WINDOW_HOURS}-hour live window each card has left. Unconfirmed and unverified
        items are flagged as published.
      </p>
      <WatchChips value={filter} onChange={setFilter} counts={countByBot(cards)} />
      <section className="watch-list feed-list" aria-label="All cards">
        {shown.map((card) => (
          <WatchCardView
            key={card.id}
            card={card}
            fade={false}
            decay={now === null ? null : decayAt(Date.parse(card.publishedAt), now, base)}
          />
        ))}
      </section>
    </main>
  );
}
