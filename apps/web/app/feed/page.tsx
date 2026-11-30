// SPDX-License-Identifier: MIT
import type { Metadata } from "next";
import { FeedScreen } from "../../components/feed-screen";
import { siteCards } from "../../lib/watch/site-cards";

export const metadata: Metadata = {
  title: "Feed",
  description: "Watch-bot briefings with sources. Unconfirmed items are flagged.",
  alternates: { types: { "application/rss+xml": "/feed.xml" } },
};

export default function FeedPage() {
  return <FeedScreen cards={siteCards()} />;
}
