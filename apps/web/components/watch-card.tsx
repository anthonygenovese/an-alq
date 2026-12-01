// SPDX-License-Identifier: MIT
import {
  FLAG_LABEL,
  OPT_IN_LABEL,
  OPT_IN_NOTE,
  cardBotLabel,
  watchBot,
  type WatchCard,
} from "../lib/watch/bots";
import Link from "next/link";
import { ageLabel, type DecayState } from "../lib/time-decay";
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

/** Verdict copy for a Red Team review card. Missing verdicts show no text. */
export function reviewVerdictText(verdict: WatchCard["verdict"]): string | null {
  if (verdict === "pass") return "Passed with no source or safety blocks";
  if (verdict === "block") return "Blocked: a source or safety issue was found";
  return null;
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
  const isReview = card.kind === "red-team-review";
  const verdictText = isReview ? reviewVerdictText(card.verdict) : null;
  return (
    <article
      id={card.id}
      className={`watch-card bot-${card.bot}${isReview ? " is-review" : ""}${card.flag ? " is-flagged" : ""}${
        card.civic?.optIn === "out" ? " is-opted-out" : ""
      }${card.restricted ? " is-restricted" : ""}${card.alsoBy ? " is-collapsed" : ""}`}
      data-opt-in={card.civic?.optIn}
      style={{ opacity }}
    >
      <header className="watch-card-head">
        <span className="watch-avatar" aria-hidden="true">
          {bot.monogram}
        </span>
        <div className="watch-card-who">
          <p className="watch-card-source">
            <strong>{cardBotLabel(card)}</strong>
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
      {isReview ? <p className="watch-review-banner">AN-ALQ Red Team review</p> : null}
      {verdictText ? (
        <p
          className={`watch-review-verdict${card.verdict === "block" ? " is-block" : ""}`}
          role="status"
        >
          {verdictText}
        </p>
      ) : null}
      {card.aiWritten ? <p className="watch-ai-label">AI-written</p> : null}
      {card.flag ? <p className={`watch-flag flag-${card.flag}`}>{FLAG_LABEL[card.flag]}</p> : null}
      {card.restricted ? (
        <p className="watch-tags">
          <span className="watch-tag watch-restricted-tag">
            <LockIcon /> Restricted
          </span>
        </p>
      ) : null}
      {card.civic || card.sample ? (
        <p className="watch-tags">
          {card.civic ? <span className="watch-tag">Public office</span> : null}
          {card.civic ? (
            <span className={`watch-tag opt-${card.civic.optIn}`}>
              {OPT_IN_LABEL[card.civic.optIn]}
            </span>
          ) : null}
          {card.sample ? (
            <span className="watch-tag watch-sample-tag">Sample · placeholder</span>
          ) : null}
        </p>
      ) : null}
      {card.civic ? (
        <div className="watch-civic">
          <p className="watch-civic-holder">{card.civic.holder}</p>
          <p className="watch-civic-office">
            {card.civic.office} · {card.civic.jurisdiction}
          </p>
          <p className={`watch-civic-note opt-${card.civic.optIn}`} role="note">
            {OPT_IN_NOTE[card.civic.optIn]}
          </p>
        </div>
      ) : null}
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
      {card.notes && card.notes.length > 0 ? (
        <div className="watch-review-notes">
          <p className="watch-review-notes-label">Non-blocking notes</p>
          <ol>
            {card.notes.map((note, index) => (
              <li key={`${card.id}-note-${index}`}>{note}</li>
            ))}
          </ol>
        </div>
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
      {card.restricted ? (
        <p className="watch-restricted-link">
          <Link href="/lumber">Open the Lumber tab</Link>
        </p>
      ) : null}
      {card.sources.length > 0 || card.sourceNote ? (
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
      ) : null}
    </article>
  );
}

/** Small padlock used for locked sources. Decorative. */
export function LockIcon() {
  return (
    <svg
      className="lock-icon"
      viewBox="0 0 16 16"
      width="11"
      height="11"
      aria-hidden="true"
      focusable="false"
    >
      <rect x="3" y="7" width="10" height="7" rx="1.5" fill="currentColor" />
      <path d="M5 7V5a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}
