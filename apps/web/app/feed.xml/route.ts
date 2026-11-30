// SPDX-License-Identifier: MIT
import { WATCH_BOTS } from "../../lib/watch/bots";
import { siteCards } from "../../lib/watch/site-cards";
import { buildRss } from "../../lib/watch/rss";

export const dynamic = "force-static";

/** Every card from every bot, as reported. */
export function GET() {
  return new Response(buildRss(siteCards(), WATCH_BOTS), {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
}
