// SPDX-License-Identifier: MIT
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/**
 * The privacy link, one per page, always in normal flow. No observers, no measured position,
 * no animation: its place comes from the page layout alone, so it cannot drift, flash, or fight
 * the theme toggle on phones. HOME renders <HomePrivacyLink /> at the end of its hero spectrum
 * block; every other route gets this one after the page content.
 */
export function PrivacyLink() {
  const pathname = usePathname();
  if (pathname === "/") return null;
  return (
    <div className="privacy-end">
      <Link href="/privacy" className="privacy-inline" aria-label="Privacy" data-privacy-inline="">
        <span className="privacy-flag" aria-hidden="true">
          🇺🇸
        </span>
        <span className="privacy-word">Privacy</span>
      </Link>
    </div>
  );
}

/**
 * HOME's privacy link: an ordinary inline link at the end of the hero spectrum block, in normal
 * flow. Its position comes from the page layout alone, so it is identical on a fresh load,
 * after visiting a node, and after any number of theme toggles.
 */
export function HomePrivacyLink() {
  return (
    <Link href="/privacy" className="privacy-inline" aria-label="Privacy" data-privacy-inline="">
      <span className="privacy-flag" aria-hidden="true">
        🇺🇸
      </span>
      <span className="privacy-word">Privacy</span>
    </Link>
  );
}
