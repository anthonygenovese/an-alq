// SPDX-License-Identifier: MIT

/**
 * Loading line for /range while the client-only trainer downloads.
 *
 * No hooks and no timers: the "still opening" line is revealed by a CSS animation delay
 * (see app/range/range.css), so it also appears when the page's JavaScript never runs or a
 * chunk fails to arrive. The reload link is a plain anchor with an empty href, which reloads
 * the current URL (including ?node=) without needing JavaScript.
 */
export function RangeLoading() {
  return (
    <div className="page-fallback range-fallback" role="status">
      <p className="range-fallback-line">Opening the range…</p>
      <p className="range-slow">
        Still opening. A slow connection or a blocked script can hold the trainer up.{" "}
        <a href="">Reload the range</a>
      </p>
    </div>
  );
}
