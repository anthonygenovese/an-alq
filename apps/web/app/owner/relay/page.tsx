// SPDX-License-Identifier: MIT
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RelayLive } from "../../../components/relay-live";
import { SHOW_EVENT_CALENDAR } from "../../../lib/watch/public-config";
import { canShowOwnerView, watchCardsFor } from "../../../lib/watch/public-view";

export const metadata: Metadata = {
  title: "Relay · owner view",
  robots: { index: false, follow: false },
};

/** Names intact. Built only on preview and local dev; production renders a 404 here. */
export default function OwnerRelayPage() {
  if (!canShowOwnerView()) notFound();
  return <RelayLive cards={watchCardsFor("owner")} ownerMode showCalendar={SHOW_EVENT_CALENDAR} />;
}
