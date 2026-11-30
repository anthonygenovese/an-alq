// SPDX-License-Identifier: MIT
/**
 * Watch display flags. No imports, so tests can read them directly. There is one public output:
 * cards render exactly as the sources and bots reported them (see lib/watch/x-sources.ts for
 * the disclaimer and auto-stop on cards about specific X accounts).
 */

/**
 * When true, RELAY shows the event calendar panel and date badges on matching cards. When
 * false, both are removed entirely (no events are even derived).
 */
export const SHOW_EVENT_CALENDAR = true;
