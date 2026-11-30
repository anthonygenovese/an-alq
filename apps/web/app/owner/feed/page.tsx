// SPDX-License-Identifier: MIT
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FeedScreen } from "../../../components/feed-screen";
import { canShowOwnerView, watchCardsFor } from "../../../lib/watch/public-view";

export const metadata: Metadata = {
  title: "Feed · owner view",
  robots: { index: false, follow: false },
};

/** Names intact. Built only on preview and local dev; production renders a 404 here. */
export default function OwnerFeedPage() {
  if (!canShowOwnerView()) notFound();
  return <FeedScreen cards={watchCardsFor("owner")} ownerMode />;
}
