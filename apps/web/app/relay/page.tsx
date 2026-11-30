// SPDX-License-Identifier: MIT
import type { Metadata } from "next";
import { RelayBoard } from "../../components/relay-board";
import { RelayLive } from "../../components/relay-live";
import { RELAY_SOURCE } from "../../lib/relay-source";

export const metadata: Metadata = {
  title: "Relay",
  description:
    RELAY_SOURCE === "nixle"
      ? "Relay board in demo mode. Synthetic fixtures. Nothing is posted."
      : "Live watch-bot briefings. Cards fade and drop off as they age.",
};

export default function RelayPage() {
  // Nixle board is kept but disconnected pending Geno's compliance re-review. See lib/relay-source.ts.
  return RELAY_SOURCE === "nixle" ? <RelayBoard /> : <RelayLive />;
}
