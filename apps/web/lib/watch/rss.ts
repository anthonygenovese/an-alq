// SPDX-License-Identifier: MIT
import type { WatchBot, WatchCard } from "./bots";

export const SITE_URL = "https://an-alq.com";
export const FEED_URL = `${SITE_URL}/feed.xml`;

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function flagText(flag: WatchCard["flag"]): string {
  if (flag === "unconfirmed") return "[UNCONFIRMED] ";
  if (flag === "unverified-claim") return "[UNVERIFIED CLAIM] ";
  return "";
}

function civicLines(card: WatchCard): string {
  if (!card.civic) return "";
  const c = card.civic;
  // Type-only imports keep this file runnable in node tests, so the short wording lives here.
  const coverage =
    c.optIn === "in"
      ? "Opted in: public statements and official schedule."
      : "Opted out of featured coverage: public record only.";
  return `${c.holder}, ${c.office}, ${c.jurisdiction}. ${coverage}`;
}

function cardTitle(card: WatchCard): string {
  const lead =
    card.title ?? (card.body.length > 90 ? `${card.body.slice(0, 87).trimEnd()}…` : card.body);
  const sample = card.restricted ? "[RESTRICTED] " : card.sample ? "[SAMPLE] " : "";
  return `${sample}${flagText(card.flag)}${card.n ? `${card.n}. ` : ""}${lead}`;
}

/**
 * RSS 2.0 for every card from every bot, newest first. One <item> per card. The bot is in
 * <category> and in the title prefix so readers can filter. No dependency on DOM or Next.
 */
export function buildRss(
  cards: readonly WatchCard[],
  bots: readonly WatchBot[],
  site: string = SITE_URL,
): string {
  const botName = (id: WatchCard["bot"]) => bots.find((b) => b.id === id)?.name ?? id;
  // A collapsed Spy/an-alq card (./dedupe.ts) names both bots: "Little Spy Bot + an-alq".
  const cardBots = (card: WatchCard) => (card.alsoBy?.bots ?? [card.bot]).map(botName).join(" + ");
  const newest = cards.reduce((max, card) => Math.max(max, Date.parse(card.publishedAt)), 0);
  const items = cards
    .map((card) => {
      const sources = card.sources.map((s) => `${s.label}: ${s.url}`).join("\n");
      const notes = card.notes?.length
        ? `Non-blocking notes:\n${card.notes.map((note, i) => `${i + 1}. ${note}`).join("\n")}`
        : "";
      const description = [
        civicLines(card),
        card.title && card.n === null ? `${card.title}: ${card.body}` : card.body,
        notes,
        card.aiWritten ? "AI-written" : "",
        card.sourceNote ? `Source note: ${card.sourceNote}` : "",
        sources ? `Sources:\n${sources}` : "",
      ]
        .filter(Boolean)
        .join("\n\n");
      const link = card.restricted
        ? `${site}/lumber`
        : (card.sources[0]?.url ?? `${site}/feed#${card.id}`);
      return [
        "    <item>",
        `      <title>${escapeXml(`${cardBots(card)} · ${cardTitle(card)}`)}</title>`,
        `      <link>${escapeXml(link)}</link>`,
        `      <guid isPermaLink="false">an-alq-watch-${escapeXml(card.id)}</guid>`,
        `      <pubDate>${new Date(card.publishedAt).toUTCString()}</pubDate>`,
        ...(card.alsoBy?.bots ?? [card.bot]).map(
          (id) => `      <category>${escapeXml(botName(id))}</category>`,
        ),
        `      <category>${escapeXml(card.briefingLabel)}</category>`,
        `      <description>${escapeXml(description)}</description>`,
        "    </item>",
      ].join("\n");
    })
    .join("\n");
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    "  <channel>",
    "    <title>AN-ALQ · Watch feed</title>",
    `    <link>${site}/feed</link>`,
    `    <atom:link href="${site}/feed.xml" rel="self" type="application/rss+xml"/>`,
    `    <description>${escapeXml(
      `Short sourced briefings from ${bots.map((b) => b.name).join(", ")}. Items marked UNCONFIRMED or UNVERIFIED CLAIM are flagged as published.`,
    )}</description>`,
    "    <language>en-us</language>",
    newest ? `    <lastBuildDate>${new Date(newest).toUTCString()}</lastBuildDate>` : "",
    items,
    "  </channel>",
    "</rss>",
    "",
  ]
    .filter((line, index, all) => line !== "" || index === all.length - 1)
    .join("\n");
}
