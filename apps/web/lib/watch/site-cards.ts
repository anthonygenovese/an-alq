// SPDX-License-Identifier: MIT
/**
 * SERVER: the cards every public surface renders (RELAY, FEED, the calendar and feed.xml):
 * the bots' briefing cards plus the Civic Watch sample cards, newest first, with the lock
 * flags applied (a locked Lumber source becomes one restricted teaser card). Pages are static,
 * so the civic samples are dated from the build time.
 */
import { WATCH_BOTS } from "./bots";
import { civicSampleCards } from "./civic";
import { WATCH_CARDS, sortedCards } from "./data";
import { applyLocks } from "./lumber-article";

export function siteCards(now: Date = new Date()) {
  return applyLocks(sortedCards([...WATCH_CARDS, ...civicSampleCards(now)]), WATCH_BOTS);
}
