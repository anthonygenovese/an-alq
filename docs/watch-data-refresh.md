<!-- SPDX-License-Identifier: MIT -->

# Watch data refresh

The watch cards on RELAY, FEED, the calendar and `feed.xml` come from one typed file,
`apps/web/lib/watch/data.ts`. Today it is refreshed by hand: briefings are copied from each bot's
chat, then pushed to a branch for review. This note covers the refresh script that exists now and
compares two ways to automate it.

## What exists now: `apps/web/scripts/refresh-watch-data.ts`

The script regenerates the `WATCH_CARDS` array from a JSON file of exported bot drops. It writes to a
**new local branch only**. It never pushes, never opens a PR, and never touches `main`, the ruleset,
production or Vercel env. Geno pushes the branch and opens the review PR by hand.

```sh
cd apps/web
# Dump the current cards in the input format (a starting point, and a round-trip check)
node --experimental-strip-types scripts/refresh-watch-data.ts --export drops.json
# Validate only
node --experimental-strip-types scripts/refresh-watch-data.ts --input drops.json --check
# Write data.ts on a new branch and commit locally (clean tree required)
node --experimental-strip-types scripts/refresh-watch-data.ts --input drops.json --branch watch-refresh/2026-11-30
pnpm test   # then push the branch and open the PR yourself
```

### Input format (version 1)

Reading another bot's chat only works from the Grok Bot box, so the export step happens there and
produces this file. One drop is one delivered briefing.

```json
{
  "version": 1,
  "drops": [
    {
      "bot": "anq",
      "briefingId": "anq-2026-11-30-morning",
      "briefingTitle": "Little Spy Bot, Monday morning: …",
      "briefingLabel": "Morning Global",
      "publishedAt": "2026-11-30T07:00:00-05:00",
      "items": [
        {
          "id": "anq-2026-11-30-morning-1",
          "section": null,
          "n": 1,
          "title": "Bolded lead.",
          "body": "Item text exactly as published, Markdown stripped.",
          "sources": [{ "label": "Outlet", "url": "https://…" }],
          "sourceNote": null,
          "flag": "unconfirmed"
        }
      ]
    }
  ]
}
```

- `bot`: one of the ids in `lib/watch/bots.ts` except `civic`.
- `publishedAt`: ISO 8601 with the ET offset (`-05:00` or `-04:00`).
- `briefingLabel`: for spy and anq, `Morning Global`, `Midday Industry & Policy` or
  `Afternoon Tech & Local`. The dedupe slot comes from this label, with the ET hour as a fallback.
- `flag`: `null`, `"unconfirmed"` (the briefing says unconfirmed) or `"unverified-claim"`
  (unverified, not independently confirmed, a company statement, no official attribution).
- `id` is optional; it defaults to `<briefingId>-<n>`.
- Items with no linked source are left out, as in data.ts today.

### Rules the script enforces

| Rule             | How                                                                                                                                                           |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lumber lock      | Refuses to run unless `lumber` is `locked: true` in `bots.ts`. It never edits `bots.ts`. Lumber cards stay in data.ts and the site keeps them off every page. |
| Civic samples    | Rejects `civic` drops. `lib/watch/civic.ts` is never written.                                                                                                 |
| No personalities | Reads the handle and name lists from `test/no-personalities.test.ts` (one list, no copy) and refuses any card that matches.                                   |
| Dedupe           | Keeps originals in data.ts and prints the Spy/an-alq pairs that will collapse at render time (`lib/watch/dedupe.ts`).                                         |
| Card shape       | Known bot, ET timestamp, at least one `https` source, valid flag, unique id, no `restricted`, `sample`, `civic` or `alsoBy` fields.                           |
| Branch           | Refuses `main`, `master`, `release*`, an existing branch name, or a dirty tree. Commits locally; no push.                                                     |

| Lumber scope | `--lumber-scope canada` (default) writes only the Canadian thread of the week's Lumber items; `--lumber-scope all` keeps every item. See the rule below. |
| Lumber privacy | Refuses if the teaser built from the new Lumber cards would name an employer or Geno, if no paragraph clears that check, or if the strip (`TEASER_BLOCKED`) was weakened. |
| Lumber headline | Prints a note when `LUMBER_EDITORIAL` (hand-written headline and deck) cites card ids that are no longer in the data; rewrite it on the same branch. Tests fail until then. |

`test/watch-refresh.test.ts` and `test/lumber-guard.test.ts` cover the round trip and each refusal.

### The Canadian rule (`--lumber-scope canada`)

A Lumber item is in the Canadian thread when any one of these holds (`isCanadian` in the script):

1. the exporter tagged it `"region": "Canada"` (case-insensitive);
2. its section or title is, or starts with, "Canada" or "Canadian";
3. its title or body mentions Canada, Canadian, Ottawa, B.C. or BC, British Columbia, Quebec or
   Québec, Ontario, Alberta, New Brunswick, Nova Scotia, Manitoba, Saskatchewan, Newfoundland,
   "softwood duties", "softwood lumber dispute", or a C$ amount.

Everything else is left out: US futures and prices, Europe, Africa, Chile and so on. Whole words
only, so "BCE" or "Canadarm" do not count. On the Dec 14 refresh (briefings Dec 6 to
Dec 9; Lumber Watch was paused Dec 9 to 14) the canada scope kept 7 of 21 Lumber items: B.C. panel
prices, the Conifex aid, the U.S. Lumber Coalition letter, the G20 trade talks, the New Brunswick
power case, the paused Crowsnest Pass harvest, and the forestry association's tariff remarks.
The employer and Geno paragraph skip still applies to the teaser.

## Monday ~7 AM ET Lumber refresh

1. **Input:** on the Grok Bot box, export the past 7 days of Lumber Watch briefings (plus any
   other bots being refreshed) to `drops.json` in the format above.
2. **Dry run:** `node --experimental-strip-types scripts/refresh-watch-data.ts --input drops.json --check`.
   The default `--lumber-scope canada` applies. It refuses to run unless Lumber is locked and the
   privacy strip holds, and it prints how many Lumber items were kept.
3. **Branch only:** run again with `--branch watch-refresh/YYYY-MM-DD`. It commits on a new local
   branch. Rewrite `LUMBER_EDITORIAL` on that branch if the script printed the note.
4. **Checks:** `pnpm test` and `pnpm build`. The build runs the Lumber lock guard before and after
   `next build`, so a leak or an unlock stops it.
5. **Preview:** push the branch (never `main`) and review the protected Vercel preview of `/lumber`,
   `/feed`, `/relay` and `/feed.xml`. The lock stays on: `/lumber` shows only the teaser.
6. **No PR, no prod:** opening a PR and anything to do with production stay with Geno.

## Lumber lock guard (blocks the build)

`apps/web/scripts/lumber-guard.ts` is part of the web `build` script:
`pnpm guard:lumber source && … && next build && pnpm guard:lumber output`. Vercel runs that
script for every deployment and CI runs it via `pnpm -r build`, so a non-zero exit means no
deployment and a red check.

- **source** (before the build): Lumber must be `locked: true`; `TEASER_BLOCKED` must still block
  FEA, Irving, J.D. Irving, Schwaiger and Geno; the Lumber page and components may have no input,
  form, password, sign-in, unlock wording, or any button besides the popup's Close.
- **output** (after the build): every built page, RSC payload, segment, `feed.xml` body and static
  client file is scanned for sentinels taken from every Lumber card (minus the teaser), for the
  employer names, and for "Geno" on `/lumber`; `/lumber` must have its popup and nothing to type
  into.

## Automating it: two options

### (a) Scheduled job that regenerates data.ts and opens a review PR

A scheduled routine on the Grok Bot box (the only place that can read the bots' chats) exports the
day's drops to the JSON file, runs the script, pushes the new branch, and leaves the PR for Geno to
open or approve.

- **Effort:** small. The script, its rules and tests exist. What is left is the export step (read
  each bot's latest drops, write the JSON) and a routine to run it after the last drop of the day.
- **Review gate:** strong. Every change is a diff in a PR that Geno reads before merge, and CI (lint,
  types, tests, the no-personalities and lumber-lock guards, gitleaks, CodeQL) runs on it. Nothing
  reaches production without a merge, which the ruleset controls.
- **Freshness:** as fresh as the schedule and the review. Realistically daily, and only after Geno
  merges. RELAY's 24-hour live window will often be empty between merges.
- **Compliance:** easiest to defend. The site stays a static build; every published line has a
  reviewer and a git history; there is no write path from a bot into production.
- **Cost:** one routine run per refresh plus a normal preview build. No new services.
- **Risk:** low. Worst case is a bad PR that does not get merged.

### (b) Bots write to Supabase or Vercel Blob; the site reads at request or ISR time

Each bot writes its drop to a table (Supabase) or a JSON object (Vercel Blob) when it publishes.
RELAY, FEED and `feed.xml` read from there at request time or with ISR (for example a 5–15 minute
revalidate), instead of from data.ts.

- **Effort:** medium to large. A schema and write credentials for each bot, a server-side reader,
  the lock, dedupe and personality rules moved into a write-time or read-time filter, a moderation
  or "hold" state, row-level security, migrations, and rewritten tests (the data layer is no longer a
  static file the tests can import).
- **Review gate:** weak unless built. Drops go live without a PR. Getting a gate back means a
  `pending/approved` status plus an approval UI, which is most of option (a) rebuilt.
- **Freshness:** best. Cards appear within the revalidate window, which suits RELAY's live view.
- **Compliance:** harder. Bots gain a direct write path to production content. The Lumber lock
  becomes a runtime filter that has to hold on every request (today it is enforced at build time
  and checked by tests over the build output). Write credentials need storing and rotating, and
  retention or deletion requests have to be handled in the store as well as in git.
- **Cost:** a database or blob store plus more function invocations; small at this traffic, but
  ongoing, and it adds a service to secure and monitor.
- **Risk:** higher. A bad or compromised write is public until someone notices.

### Recommendation

Use **(a)** now. It keeps the review gate, the ruleset and the build-time guards (Lumber lock,
no-personalities, dedupe) exactly where they are, and most of it is already built. Revisit **(b)**
only if RELAY's freshness becomes the priority, and then add a `pending/approved` state so a person
still approves what goes public.
