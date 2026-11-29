// SPDX-License-Identifier: MIT
import type { ReactNode } from "react";
import Link from "next/link";
import { TRAINING_DISCLAIMER } from "@an-alq/emitters";
import "./lander-variants.css";

const SURFACES = [
  { href: "/range", label: "Range" },
  { href: "/map", label: "Map" },
  { href: "/tiers", label: "Tiers" },
  { href: "/relay", label: "Relay demo" },
] as const;

export function VariantFrame({
  variant,
  enter,
  surfaces = true,
  locked = false,
  children,
}: {
  variant: "lv1" | "lv2" | "lv3" | "lv4";
  enter?: { href: string; label: string };
  surfaces?: boolean;
  /** HOME: one fixed, non-scrolling business-card screen. */
  locked?: boolean;
  children: ReactNode;
}) {
  return (
    <main className={locked ? `lv ${variant} lv-locked` : `lv ${variant}`}>
      {enter ? (
        <div className="lv-tools">
          <Link className="lv-enter" href={enter.href}>
            {enter.label}
          </Link>
        </div>
      ) : null}
      {children}
      <footer className="lv-foot">
        <p>{TRAINING_DISCLAIMER}</p>
        {/* Privacy lives in the global floating link (components/privacy-link.tsx), once per page. */}
        {surfaces ? (
          <nav aria-label="Surfaces">
            {SURFACES.map((link) => (
              <Link key={link.href} href={link.href}>
                {link.label}
              </Link>
            ))}
          </nav>
        ) : null}
      </footer>
    </main>
  );
}
