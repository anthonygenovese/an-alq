// SPDX-License-Identifier: MIT
import { WATCH_BOTS } from "../../lib/watch/bots";
import { WATCH_CARDS, sortedCards } from "../../lib/watch/data";
import { cardsForActiveSources, disclaimerFor } from "../../lib/watch/x-sources";
import { SITE_URL, buildRss } from "../../lib/watch/rss";

export const dynamic = "force-static";

/** Every card as reported. Items about the affected X accounts carry the disclaimer. */
export function GET() {
  return new Response(
    buildRss(cardsForActiveSources(sortedCards(WATCH_CARDS)), WATCH_BOTS, SITE_URL, disclaimerFor),
    {
      headers: {
        "Content-Type": "application/rss+xml; charset=utf-8",
        "Cache-Control": "public, max-age=300",
      },
    },
  );
}
