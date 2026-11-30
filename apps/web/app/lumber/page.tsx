// SPDX-License-Identifier: MIT
import type { Metadata } from "next";
import { LumberArticleView } from "../../components/lumber-article";
import { LumberLocked } from "../../components/lumber-locked";
import { isLocked } from "../../lib/watch/bots";
import { WATCH_CARDS } from "../../lib/watch/data";
import { buildLumberArticle, lumberTeaser } from "../../lib/watch/lumber-article";

export const metadata: Metadata = {
  title: "Lumber",
  description: "Lumber Watch feature story.",
};

export default function LumberPage() {
  // Built on the server. While locked, only the teaser strings are rendered or passed on.
  const article = buildLumberArticle(WATCH_CARDS.filter((card) => card.bot === "lumber"));
  if (isLocked("lumber")) return <LumberLocked teaser={lumberTeaser(article)} />;
  return <LumberArticleView article={article} />;
}
