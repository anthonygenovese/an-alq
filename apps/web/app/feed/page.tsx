// SPDX-License-Identifier: MIT
import type { Metadata } from "next";
import { FeedScreen } from "../../components/feed-screen";
import { canShowOwnerView, watchCardsFor } from "../../lib/watch/public-view";

export const metadata: Metadata = {
  title: "Feed",
  description: "Watch-bot briefings with sources. Unconfirmed items are flagged.",
  alternates: { types: { "application/rss+xml": "/feed.xml" } },
};

export default function FeedPage() {
  // Public view: cards are stripped here, on the server, before they reach the client.
  return (
    <FeedScreen
      cards={watchCardsFor("public")}
      ownerHref={canShowOwnerView() ? "/owner/feed" : null}
    />
  );
}
