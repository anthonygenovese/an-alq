// SPDX-License-Identifier: MIT
import { WATCH_BOTS } from "../../lib/watch/bots";
import { watchCardsFor } from "../../lib/watch/public-view";
import { buildRss } from "../../lib/watch/rss";

export const dynamic = "force-static";

/** Always the public rendering: stripped whenever PUBLIC_STRIP_PERSONALITIES is true. */
export function GET() {
  return new Response(buildRss(watchCardsFor("public"), WATCH_BOTS), {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
}
