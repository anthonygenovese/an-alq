// SPDX-License-Identifier: MIT
import { FLAG_LABEL, watchBot, type WatchCard } from "../lib/watch/bots";
import { ageLabel, type DecayState } from "../lib/time-decay";
import { disclaimerFor } from "../lib/watch/x-sources";
import { DecayRing } from "./decay-ring";

const STAMP = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  weekday: "short",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

export function stampET(iso: string): string {
  return `${STAMP.format(new Date(iso))} ET`;
}

/**
 * One watch-bot card. RELAY passes a decay state (opacity + ring); FEED passes one for the
 * ring only. Opacity is the only style that changes over time, so aging never reflows.
 */
export function WatchCardView({
  card,
  decay,
  fade = true,
  badges,
}: {
  card: WatchCard;
  decay: DecayState | null;
  fade?: boolean;
  /** Date badges from the event calendar. Omitted when the calendar is off. */
  badges?: { key: string; label: string; onSelect: () => void }[] | undefined;
}) {
  const bot = watchBot(card.bot);
  const opacity = fade && decay ? decay.opacity : 1;
  const disclaimer = disclaimerFor(card);
  return (
    <article
      id={card.id}
      className={`watch-card bot-${card.bot}${card.flag ? " is-flagged" : ""}`}
      style={{ opacity }}
    >
      <header className="watch-card-head">
        <span className="watch-avatar" aria-hidden="true">
          {bot.monogram}
        </span>
        <div className="watch-card-who">
          <p className="watch-card-source">
            <strong>{bot.name}</strong>
            <span aria-hidden="true"> · </span>
            <span>{card.briefingLabel}</span>
          </p>
          <p className="watch-card-time">
            <time dateTime={card.publishedAt}>{stampET(card.publishedAt)}</time>
            {decay ? <span className="watch-card-age"> · {ageLabel(decay.ageMs)} ago</span> : null}
          </p>
        </div>
        <DecayRing
          remaining={decay?.remaining ?? 0}
          label={decay ? `${Math.round((decay.remaining ?? 0) * 100)}% of window left` : undefined}
        />
      </header>
      {card.flag ? <p className={`watch-flag flag-${card.flag}`}>{FLAG_LABEL[card.flag]}</p> : null}
      {card.section || card.title ? (
        <h3 className="watch-card-title">
          {card.section ? <span className="watch-card-section">{card.section}</span> : null}
          {card.title ? (
            <span>
              {card.n ? `${card.n}. ` : ""}
              {card.title}
            </span>
          ) : null}
        </h3>
      ) : null}
      <p className="watch-card-body">{card.body}</p>
      {disclaimer ? (
        <p className="watch-disclaimer" role="note">
          {disclaimer}
        </p>
      ) : null}
      {badges && badges.length > 0 ? (
        <div className="watch-badges">
          {badges.map((badge) => (
            <button
              key={badge.key}
              type="button"
              className="watch-badge"
              onClick={badge.onSelect}
              aria-label={`Show ${badge.label} in the calendar`}
            >
              {badge.label}
            </button>
          ))}
        </div>
      ) : null}
      <ul className="watch-card-sources" aria-label="Sources">
        {card.sources.map((source) => (
          <li key={source.url}>
            <a href={source.url} target="_blank" rel="noopener noreferrer">
              {source.label}
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          </li>
        ))}
        {card.sourceNote ? <li className="watch-card-note">{card.sourceNote}</li> : null}
      </ul>
    </article>
  );
}
