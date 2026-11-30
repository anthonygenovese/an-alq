// SPDX-License-Identifier: MIT
import { FLAG_LABEL } from "../lib/watch/bots";
import type { LumberArticle } from "../lib/watch/lumber-article";
import "./lumber.css";

/**
 * Server component: the full Lumber Watch feature story (only rendered when the source is
 * unlocked). Original editorial layout; system serif stack, an-alq theme colours.
 */
export function LumberArticleView({ article }: { article: LumberArticle }) {
  return (
    <main className="lumber">
      <article className="lumber-story">
        <header className="lumber-head">
          <p className="lumber-kicker">Lumber Watch · Feature</p>
          <h1 className="lumber-headline">{article.headline}</h1>
          <p className="lumber-deck">{article.deck}</p>
          <p className="lumber-byline">
            <span>{article.byline}</span>
            <span aria-hidden="true"> · </span>
            <span className="lumber-dateline">{article.dateline}</span>
          </p>
        </header>
        <div className="lumber-body">
          {article.sections.map((section, i) => (
            <section key={section.heading ?? `lead-${i}`} className="lumber-section">
              {section.heading ? <h2 className="lumber-subhead">{section.heading}</h2> : null}
              {section.paragraphs.map((p) => (
                <p key={p.cardId} className={i === 0 ? "lumber-lede" : undefined}>
                  {p.flag ? <span className="lumber-flag">{FLAG_LABEL[p.flag]}: </span> : null}
                  {p.text}
                  {p.notes.map((n) => (
                    <sup key={n}>
                      <a href={`#note-${n}`} aria-label={`Source note ${n}`}>
                        {n}
                      </a>
                    </sup>
                  ))}
                </p>
              ))}
            </section>
          ))}
        </div>
        <footer className="lumber-notes">
          <h2 className="lumber-subhead">Sources</h2>
          <ol>
            {article.notes.map((note) => (
              <li key={note.n} id={`note-${note.n}`}>
                <a href={note.url} target="_blank" rel="noopener noreferrer">
                  {note.label}
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              </li>
            ))}
          </ol>
          <p className="lumber-fineprint">
            Compiled from Lumber Watch&apos;s daily briefings. Text is the briefings&apos; own,
            lightly arranged; nothing was added.
          </p>
        </footer>
      </article>
    </main>
  );
}
