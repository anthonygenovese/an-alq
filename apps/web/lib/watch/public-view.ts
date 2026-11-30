// SPDX-License-Identifier: MIT
/**
 * SERVER ONLY. The one place pages and feed.xml get watch cards from. Stripping runs here, on
 * the server, so names never reach public HTML, the client bundle or feed.xml.
 */
import type { WatchCard } from "./bots";
import { WATCH_CARDS, sortedCards } from "./data";
import { cardsForView, ownerViewAllowed, type CardView } from "./public-config";
import { stripCards } from "./strip-personalities";

function deployEnv() {
  return { VERCEL_ENV: process.env.VERCEL_ENV, NODE_ENV: process.env.NODE_ENV };
}

export function canShowOwnerView(): boolean {
  return ownerViewAllowed(deployEnv());
}

export function watchCardsFor(view: CardView): WatchCard[] {
  return cardsForView(sortedCards(WATCH_CARDS), { view, env: deployEnv() }, stripCards);
}
