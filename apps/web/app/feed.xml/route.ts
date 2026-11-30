// SPDX-License-Identifier: MIT
import { WATCH_BOTS } from "../../lib/watch/bots";
import { siteCards } from "../../lib/watch/site-cards";
import { buildRss } from "../../lib/watch/rss";
import { dedupeCards } from "../../lib/watch/dedupe";

export const dynamic = "force-static";

/** Every card from every bot, as reported; a Spy/an-alq pair from the same drop and source is one item. */
export function GET() {
  return new Response(buildRss(dedupeCards(siteCards()), WATCH_BOTS), {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
}
