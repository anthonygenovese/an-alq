// SPDX-License-Identifier: MIT
"use client";

import Link from "next/link";

/**
 * /range error screen. A failed trainer chunk or a crash in the range shows this instead of
 * leaving "Opening the range…" on screen. Reload fetches the trainer again; "Try again" alone
 * cannot, because a failed dynamic import stays cached until the page reloads.
 */
export default function RangeError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="landing range-error">
      <section>
        <p className="eyebrow">Range</p>
        <h1 className="page-fallback">The range did not load.</h1>
        <p className="lede">
          The trainer could not start. A slow connection or a blocked script is the usual cause.
        </p>
        <div className="actions">
          <button type="button" onClick={() => window.location.reload()}>
            Reload the range
          </button>
          <button type="button" onClick={() => reset()}>
            Try again
          </button>
          <Link href="/">Back to the console</Link>
        </div>
      </section>
    </main>
  );
}
