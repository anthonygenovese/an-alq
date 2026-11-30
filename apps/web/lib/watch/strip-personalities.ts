// SPDX-License-Identifier: MIT
/**
 * Public render transform: swaps tracked personalities for neutral labels. Pure functions.
 * Input cards are never mutated; every call returns new objects. Running it twice gives the
 * same result as running it once (labels never match a name or handle).
 *
 * What it touches: every display string on a card (briefing title and label, section, title,
 * body, source note, source link labels). What it never touches: source URLs (`href`). A link
 * label that is a handle, such as "x.com/nickshirleyy", becomes "Commentator A profile" while
 * the href still points at the original page, so readers can follow the source.
 *
 * Not on the list on purpose: public officials and heads of government named in ordinary news
 * items (for example a district attorney or a prime minister).
 */
import type { WatchCard } from "./bots";

export type Personality = {
  id: string;
  /** Neutral label shown on the public site. */
  label: string;
  /** Display names and aliases, any case. Possessives ('s, ’s) are handled. */
  names: readonly string[];
  /** Social handles without "@", any case. */
  handles: readonly string[];
};

/** The one personality list. Add names and handles here, nowhere else. */
export const PERSONALITIES: readonly Personality[] = [
  {
    id: "nick-shirley",
    label: "Commentator A",
    names: ["Nick Shirley", "Shirley"],
    handles: ["nickshirleyy"],
  },
  {
    id: "zack-x",
    label: "Commentator B",
    names: ["Zack X", "Zak X", "Zach X"],
    handles: ["GDaddyzs"],
  },
  {
    id: "jake-lang",
    label: "Activist C",
    names: ["Jake Lang"],
    handles: ["JakeLang"],
  },
  {
    id: "dalton",
    label: "Streamer D",
    names: [
      "Dalton Eatherly",
      "Chud the Builder",
      "ChudTheBuilder",
      "Death-Early",
      "Eatherly",
      "Dalton",
    ],
    handles: ["chudthebuilder"],
  },
  {
    id: "charlie-kirk",
    label: "a commentator",
    names: ["Charlie Kirk"],
    handles: [],
  },
];

const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

type Rule = { pattern: RegExp; label: string; possessive: boolean };

function buildRules(list: readonly Personality[]): Rule[] {
  const rules: { source: string; label: string; possessive: boolean; length: number }[] = [];
  for (const person of list) {
    for (const handle of person.handles) {
      // Profile paths first, so "x.com/handle" reads as "<label> profile".
      rules.push({
        source: `(?:https?:\\/\\/)?(?:www\\.)?(?:x|twitter)\\.com\\/@?${escape(handle)}\\b`,
        label: `${person.label} profile`,
        possessive: false,
        length: 1000 + handle.length,
      });
      rules.push({
        source: `@${escape(handle)}\\b|\\b${escape(handle)}\\b`,
        label: person.label,
        possessive: true,
        length: 500 + handle.length,
      });
    }
    for (const name of person.names) {
      rules.push({
        source: `(?<![\\w-])${escape(name)}(?![\\w-])`,
        label: person.label,
        possessive: true,
        length: name.length,
      });
    }
  }
  return rules
    .sort((a, b) => b.length - a.length)
    .map((rule) => ({
      pattern: new RegExp(`(${rule.source})(['’]s)?`, "gi"),
      label: rule.label,
      possessive: rule.possessive,
    }));
}

const DEFAULT_RULES = buildRules(PERSONALITIES);

/** "(aka X, Y, Z)" alias lists only exist to name someone; drop them. */
const ALIAS_LIST = /\s*\((?:aka|a\.k\.a\.)\s[^)]*\)/gi;

function capitaliseSentenceStarts(text: string, labels: readonly string[]): string {
  let out = text;
  for (const label of labels) {
    if (label[0] === label[0]?.toUpperCase()) continue;
    const upper = label[0]!.toUpperCase() + label.slice(1);
    out = out.replace(new RegExp(`(^|[.!?]\\s+)${escape(label)}`, "g"), `$1${upper}`);
  }
  return out;
}

export function stripText(text: string, list: readonly Personality[] = PERSONALITIES): string {
  const rules = list === PERSONALITIES ? DEFAULT_RULES : buildRules(list);
  let out = text.replace(ALIAS_LIST, "");
  for (const rule of rules) {
    out = out.replace(rule.pattern, (_match, _name: string, poss: string | undefined) =>
      poss && rule.possessive ? `${rule.label}${poss}` : rule.label,
    );
  }
  return capitaliseSentenceStarts(
    out,
    list.map((p) => p.label),
  );
}

const stripMaybe = (value: string | null, list: readonly Personality[]) =>
  value === null ? null : stripText(value, list);

/** New card with every display string stripped. URLs are copied unchanged. */
export function stripCard(
  card: WatchCard,
  list: readonly Personality[] = PERSONALITIES,
): WatchCard {
  return {
    ...card,
    briefingTitle: stripText(card.briefingTitle, list),
    briefingLabel: stripText(card.briefingLabel, list),
    section: stripMaybe(card.section, list),
    title: stripMaybe(card.title, list),
    body: stripText(card.body, list),
    sourceNote: stripMaybe(card.sourceNote, list),
    sources: card.sources.map((source) => ({
      label: stripText(source.label, list),
      url: source.url,
    })),
  };
}

export function stripCards(
  cards: readonly WatchCard[],
  list: readonly Personality[] = PERSONALITIES,
): WatchCard[] {
  return cards.map((card) => stripCard(card, list));
}
