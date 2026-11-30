// SPDX-License-Identifier: MIT
import { LUMBER_LOCK_COPY, type LumberTeaser } from "../lib/watch/lumber-article";
import { RestrictedModal } from "./restricted-modal";
import "./lumber.css";

const PLACEHOLDER_LINES = [92, 100, 86, 97, 74, 100, 90, 63];

/**
 * Server component for the locked Lumber tab: the teaser strings only, then decorative
 * placeholder lines under a fade (not the real text), the disclaimer and the access popup.
 * There is no input, code field or unlock control of any kind.
 */
export function LumberLocked({ teaser }: { teaser: LumberTeaser }) {
  return (
    <main className="lumber is-locked">
      <article className="lumber-story">
        <header className="lumber-head">
          <p className="lumber-kicker">Lumber Watch · Feature</p>
          <h1 className="lumber-headline">{teaser.headline}</h1>
          <p className="lumber-deck">{teaser.deck}</p>
          <p className="lumber-byline">
            <span>{teaser.byline}</span>
            <span aria-hidden="true"> · </span>
            <span className="lumber-dateline">{teaser.dateline}</span>
          </p>
        </header>
        <div className="lumber-teaser">
          <p className="lumber-lede">{teaser.lede}</p>
          <div className="lumber-cutoff" id="lumber-cutoff" aria-hidden="true">
            {PLACEHOLDER_LINES.map((width, i) => (
              <span key={i} className="lumber-ghost-line" style={{ width: `${width}%` }} />
            ))}
          </div>
        </div>
        <p className="lumber-disclaimer" role="note">
          {LUMBER_LOCK_COPY.disclaimer}
        </p>
      </article>
      <RestrictedModal message={LUMBER_LOCK_COPY.popup} closeLabel={LUMBER_LOCK_COPY.close} />
    </main>
  );
}
