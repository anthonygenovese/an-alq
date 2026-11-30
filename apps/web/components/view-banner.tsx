// SPDX-License-Identifier: MIT
import Link from "next/link";

/**
 * Shown only where the server allows the owner view (preview builds and local dev). On
 * production `ownerHref` is null and `ownerMode` is never true, so nothing renders.
 */
export function ViewBanner({
  ownerMode,
  ownerHref,
  publicHref,
}: {
  ownerMode: boolean;
  ownerHref: string | null;
  publicHref: string;
}) {
  if (ownerMode) {
    return (
      <p className="watch-view-banner is-owner" role="note">
        Owner view: names intact. Preview and local only, never served on production.{" "}
        <Link href={publicHref}>See the public view</Link>
      </p>
    );
  }
  if (!ownerHref) return null;
  return (
    <p className="watch-view-banner" role="note">
      Public view: personalities replaced with neutral labels.{" "}
      <Link href={ownerHref}>Owner view (preview only)</Link>
    </p>
  );
}
