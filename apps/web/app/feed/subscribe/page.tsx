// SPDX-License-Identifier: MIT
import type { Metadata } from "next";
import { FeedSubscribe } from "../../../components/feed-subscribe";

export const metadata: Metadata = {
  title: "Subscribe",
  description: "Copy the AN-ALQ watch feed URL and add it to a reader.",
  alternates: { types: { "application/rss+xml": "/feed.xml" } },
};

export default function FeedSubscribePage() {
  return <FeedSubscribe />;
}
