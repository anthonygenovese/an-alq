// SPDX-License-Identifier: MIT
"use client";

import Link from "next/link";

/**
 * App-level error screen. A crash shows this message instead of a blank or black page.
 */
export default function Error({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="landing">
      <section>
        <p className="eyebrow">Error</p>
        <h1 className="page-fallback">Something went wrong.</h1>
        <p className="lede">
          This page hit a problem. You can try again, or go back to the console.
        </p>
        <div className="actions">
          <button type="button" onClick={() => reset()}>
            Try again
          </button>
          <Link href="/">Back to the console</Link>
        </div>
      </section>
    </main>
  );
}
