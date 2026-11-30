// SPDX-License-Identifier: MIT
import type { Metadata } from "next";
import { FeedScreen } from "../../components/feed-screen";
import { WATCH_CARDS, sortedCards } from "../../lib/watch/data";
import { cardsForActiveSources } from "../../lib/watch/x-sources";

export const metadata: Metadata = {
  title: "Feed",
  description: "Watch-bot briefings with sources. Unconfirmed items are flagged.",
  alternates: { types: { "application/rss+xml": "/feed.xml" } },
};

export default function FeedPage() {
  return <FeedScreen cards={cardsForActiveSources(sortedCards(WATCH_CARDS))} />;
}
