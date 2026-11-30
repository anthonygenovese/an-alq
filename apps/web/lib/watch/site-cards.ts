// SPDX-License-Identifier: MIT
/**
 * SERVER: the cards every public surface renders (RELAY, FEED, the calendar and feed.xml):
 * the bots' briefing cards plus the Civic Watch sample cards, newest first. Pages are static,
 * so the civic samples are dated from the build time.
 */
import { civicSampleCards } from "./civic";
import { WATCH_CARDS, sortedCards } from "./data";

export function siteCards(now: Date = new Date()) {
  return sortedCards([...WATCH_CARDS, ...civicSampleCards(now)]);
}
