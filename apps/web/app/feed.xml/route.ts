// SPDX-License-Identifier: MIT
import { WATCH_BOTS } from "../../lib/watch/bots";
import { WATCH_CARDS, sortedCards } from "../../lib/watch/data";
import { buildRss } from "../../lib/watch/rss";

export const dynamic = "force-static";

/** Every card from every bot, as reported. */
export function GET() {
  return new Response(buildRss(sortedCards(WATCH_CARDS), WATCH_BOTS), {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
}
