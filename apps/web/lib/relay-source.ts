// SPDX-License-Identifier: MIT
/**
 * Which source the RELAY tab renders.
 *
 * - "spybot" (default): the watch-bot cards (Little Spy Bot and the other watch bots) from
 *   lib/watch/data.ts, through the shared time-decay module. No network calls.
 * - "nixle": the original public-alert board (components/relay-board.tsx), which reads
 *   /api/relay/snapshot (Nixle via @an-alq/relay/live).
 *
 * PENDING GENO'S COMPLIANCE RE-REVIEW: the Nixle pieces (relay-board.tsx, its attribution
 * and DISCLAIMER copy, the /api/relay/snapshot, /api/cron/relay and /api/ingest routes, the
 * deletion sync and tests in apps/relay) are kept intact and untouched. They are only
 * disconnected from the RELAY view on this branch. To re-enable, set RELAY_SOURCE to "nixle".
 */
export type RelaySource = "spybot" | "nixle";

export const RELAY_SOURCE: RelaySource = "spybot";
