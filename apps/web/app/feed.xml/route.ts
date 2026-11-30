// SPDX-License-Identifier: MIT
import { WATCH_BOTS, sortedCards } from "../../lib/watch/data";
import { buildRss } from "../../lib/watch/rss";

export const dynamic = "force-static";

export function GET() {
  return new Response(buildRss(sortedCards(), WATCH_BOTS), {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
}
