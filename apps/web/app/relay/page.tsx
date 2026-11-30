// SPDX-License-Identifier: MIT
import type { Metadata } from "next";
import { RelayBoard } from "../../components/relay-board";
import { RelayLive } from "../../components/relay-live";
import { RELAY_SOURCE } from "../../lib/relay-source";
import { SHOW_EVENT_CALENDAR } from "../../lib/watch/public-config";
import { canShowOwnerView, watchCardsFor } from "../../lib/watch/public-view";

export const metadata: Metadata = {
  title: "Relay",
  description:
    RELAY_SOURCE === "nixle"
      ? "Relay board in demo mode. Synthetic fixtures. Nothing is posted."
      : "Live watch-bot briefings. Cards fade and drop off as they age.",
};

export default function RelayPage() {
  // Nixle board is kept but disconnected pending Geno's compliance re-review. See lib/relay-source.ts.
  if (RELAY_SOURCE === "nixle") return <RelayBoard />;
  // Public view: cards are stripped here, on the server, before they reach the client.
  return (
    <RelayLive
      cards={watchCardsFor("public")}
      ownerHref={canShowOwnerView() ? "/owner/relay" : null}
      showCalendar={SHOW_EVENT_CALENDAR}
    />
  );
}
