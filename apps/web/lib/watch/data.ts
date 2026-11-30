// SPDX-License-Identifier: MIT
/**
 * The single typed data layer for the watch bots. RELAY (live, decaying view), FEED
 * (archive) and /feed.xml all import WATCH_CARDS from here. Every card carries its `bot`.
 *
 * Content: real briefings copied from each bot's chat with Geno. Titles, text and source
 * URLs are as published; only Markdown markup was stripped and inline citations were moved
 * into `sources`. Lines with no source link ("nothing new", "X summary only") are left out
 * because every card needs a linked source. Do not add or reword claims here.
 *
 * `flag` follows the briefing's own wording: "unconfirmed" when it says unconfirmed;
 * "unverified-claim" when it says unverified, not independently confirmed, a company
 * statement, or no official attribution.
 *
 * Snapshot (all times ET):
 * - Little Spy Bot: Thu Nov 26 midday + afternoon, Fri Nov 27 morning + midday + afternoon.
 * - Defense Watch: Sat Nov 28 and Sun Nov 29 daily digests.
 * - Critical Materials Watch: Sun Nov 29.
 * - Lumber Watch: Fri Nov 27, Sat Nov 28, Sun Nov 29.
 * - Starlink Safety Watch: Thu Nov 26 and Fri Nov 27 morning briefings.
 */

export type WatchBotId = "spy" | "defense" | "materials" | "lumber" | "starlink";

export type WatchBot = {
  id: WatchBotId;
  name: string;
  /** Chip label inside RELAY and FEED. */
  chip: string;
  /** Two-letter avatar monogram. */
  monogram: string;
  cadence: string;
};

export const WATCH_BOTS: readonly WatchBot[] = [
  {
    id: "spy",
    name: "Little Spy Bot",
    chip: "Spy",
    monogram: "LS",
    cadence: "Weekdays ~7 AM, ~12 PM, ~5 PM ET",
  },
  {
    id: "defense",
    name: "Defense Watch",
    chip: "Defense",
    monogram: "DW",
    cadence: "Daily digest",
  },
  {
    id: "materials",
    name: "Critical Materials Watch",
    chip: "Materials",
    monogram: "CM",
    cadence: "Morning briefing",
  },
  {
    id: "lumber",
    name: "Lumber Watch",
    chip: "Lumber",
    monogram: "LW",
    cadence: "Daily morning briefing",
  },
  {
    id: "starlink",
    name: "Starlink Safety Watch",
    chip: "Starlink",
    monogram: "SS",
    cadence: "Weekdays ~8:13 AM ET",
  },
];

export function watchBot(id: WatchBotId): WatchBot {
  return WATCH_BOTS.find((bot) => bot.id === id) ?? WATCH_BOTS[0]!;
}

export function isWatchBotId(value: string | null | undefined): value is WatchBotId {
  return WATCH_BOTS.some((bot) => bot.id === value);
}

export type WatchSource = { label: string; url: string };

export type WatchFlag = "unconfirmed" | "unverified-claim" | null;

export const FLAG_LABEL: Record<NonNullable<WatchFlag>, string> = {
  unconfirmed: "Unconfirmed",
  "unverified-claim": "Unverified claim",
};

export type WatchCard = {
  id: string;
  bot: WatchBotId;
  briefingId: string;
  briefingTitle: string;
  /** e.g. "Morning Global", "Daily digest". Shown after the bot name. */
  briefingLabel: string;
  /** When the briefing was delivered, ISO 8601 with the ET offset. */
  publishedAt: string;
  section: string | null;
  n: number | null;
  title: string | null;
  body: string;
  sources: WatchSource[];
  /** Text the briefing put after the source link, e.g. "(event Nov 25, 2 days old)". */
  sourceNote: string | null;
  flag: WatchFlag;
};

export const WATCH_CARDS: readonly WatchCard[] = [
  {
    id: "spy-2026-11-26-midday-1",
    bot: "spy",
    briefingId: "spy-2026-11-26-midday",
    briefingTitle:
      "Little Spy Bot, Thursday midday: Thanksgiving quiet, but the paperwork kept moving 🦃📡",
    briefingLabel: "Midday Industry & Policy",
    publishedAt: "2026-11-26T12:01:00-05:00",
    section: null,
    n: 1,
    title: "DOJ says drone detection is generally legal.",
    body: "On Wednesday, Justice issued an opinion that law enforcement can use acoustic, EO/IR, radar, and RF drone detection without running afoul of the Pen-Trap Statute or the Wiretap Act. That's a big legal green light for detection, but it covers detecting drones, not taking them down.",
    sources: [
      {
        label: "DOJ",
        url: "https://www.justice.gov/opa/pr/justice-department-clarifies-lawful-use-drone-detection-technologies-protect-americans",
      },
    ],
    sourceNote: null,
    flag: null,
  },
  {
    id: "spy-2026-11-26-midday-2",
    bot: "spy",
    briefingId: "spy-2026-11-26-midday",
    briefingTitle:
      "Little Spy Bot, Thursday midday: Thanksgiving quiet, but the paperwork kept moving 🦃📡",
    briefingLabel: "Midday Industry & Policy",
    publishedAt: "2026-11-26T12:01:00-05:00",
    section: null,
    n: 2,
    title: "UK is still looking for a partner on a jammer missile.",
    body: "In a parliamentary answer, Minister Luke Pollard said the MoD still backs MBDA's search for an international partner on SPEAR EW, a small cruise missile that jams air defenses up close. He gave no names until a deal is signed.",
    sources: [
      {
        label: "UK Defence Journal",
        url: "https://ukdefencejournal.org.uk/mod-backing-mbda-search-for-spear-ew-partner/",
      },
    ],
    sourceNote: null,
    flag: null,
  },
  {
    id: "spy-2026-11-26-midday-3",
    bot: "spy",
    briefingId: "spy-2026-11-26-midday",
    briefingTitle:
      "Little Spy Bot, Thursday midday: Thanksgiving quiet, but the paperwork kept moving 🦃📡",
    briefingLabel: "Midday Industry & Policy",
    publishedAt: "2026-11-26T12:01:00-05:00",
    section: null,
    n: 3,
    title: "$7.1B Navy EW contract (recap).",
    body: "28 firms, including Lockheed, Northrop, Raytheon, and BAE, won spots on a 10-year SEWIP contract to upgrade the AN/SLQ-32 shipboard EW suite. The award was announced last Friday (Nov 20), and new write-ups are still coming out.",
    sources: [
      {
        label: "Washington Technology",
        url: "https://www.washingtontechnology.com/contracts/2026/11/navy-chooses-28-71b-electronic-warfare-upgrade-contract/417369/",
      },
    ],
    sourceNote: null,
    flag: null,
  },
  {
    id: "spy-2026-11-26-midday-4",
    bot: "spy",
    briefingId: "spy-2026-11-26-midday",
    briefingTitle:
      "Little Spy Bot, Thursday midday: Thanksgiving quiet, but the paperwork kept moving 🦃📡",
    briefingLabel: "Midday Industry & Policy",
    publishedAt: "2026-11-26T12:01:00-05:00",
    section: null,
    n: 4,
    title: "DroneShield system goes live for the Pentagon's drone task force.",
    body: "DroneShield says its fixed-site setup for JIATF-401 has reached initial operating capability. It pairs DroneShield's RF sensing and jamming with Echodyne radar. The company announced it Nov 23 and coverage landed today; the claim comes from the company, so it's not independently verified.",
    sources: [
      {
        label: "DroneNR",
        url: "https://dronenr.com/2026/11/26/droneshield-echodyne-jiatf-401-fixed-site/",
      },
    ],
    sourceNote: null,
    flag: "unverified-claim",
  },
  {
    id: "spy-2026-11-26-afternoon-1",
    bot: "spy",
    briefingId: "spy-2026-11-26-afternoon",
    briefingTitle:
      "Little Spy Bot, Thursday afternoon: lasers get faster and the cops get a rulebook for drone sniffing",
    briefingLabel: "Afternoon Tech & Local",
    publishedAt: "2026-11-26T16:47:00-05:00",
    section: null,
    n: 1,
    title: "A laser takes down a jet drone, a first for Ukraine.",
    body: "Ukraine says its Blysk combat laser, built by Carmine Sky, shot down a Russian jet-powered Geran drone guarding a critical site. Officials say the system is still in combat trials and isn't in mass production yet.",
    sources: [
      {
        label: "CBS News",
        url: "https://www.cbsnews.com/news/russia-ukraine-war-laser-interception-russian-jet-powered-geran-drone/",
      },
      {
        label: "Kyiv Independent",
        url: "https://kyivindependent.com/ukrainian-combat-lasers-intercept-russian-jet-powered-drone-for-first-time/",
      },
    ],
    sourceNote: null,
    flag: null,
  },
  {
    id: "spy-2026-11-26-afternoon-2",
    bot: "spy",
    briefingId: "spy-2026-11-26-afternoon",
    briefingTitle:
      "Little Spy Bot, Thursday afternoon: lasers get faster and the cops get a rulebook for drone sniffing",
    briefingLabel: "Afternoon Tech & Local",
    publishedAt: "2026-11-26T16:47:00-05:00",
    section: null,
    n: 2,
    title: "DOJ gives local police the green light on drone detection.",
    body: "On Nov 25 the Justice Department issued an opinion saying federal, state and local law enforcement can lawfully use acoustic, EO/IR, radar and radio-frequency (RF) drone-detection tools under the wiretap and pen-trap laws. That matters for NJ and NYC departments that have been buying drone gear.",
    sources: [
      {
        label: "DOJ",
        url: "https://www.justice.gov/opa/pr/justice-department-clarifies-lawful-use-drone-detection-technologies-protect-americans",
      },
    ],
    sourceNote: null,
    flag: null,
  },
  {
    id: "spy-2026-11-26-afternoon-3",
    bot: "spy",
    briefingId: "spy-2026-11-26-afternoon",
    briefingTitle:
      "Little Spy Bot, Thursday afternoon: lasers get faster and the cops get a rulebook for drone sniffing",
    briefingLabel: "Afternoon Tech & Local",
    publishedAt: "2026-11-26T16:47:00-05:00",
    section: null,
    n: 3,
    title: 'LaGuardia "missile alert" is ⚠️ UNCONFIRMED.',
    body: "On Wednesday night, X posts claimed LGA tower warned pilots about a possible shoulder-fired missile sighting east of the airport. As of 7 PM ET Wednesday, the reporter found no statement from the FAA, Port Authority or NYPD, and no ground stop at LGA, JFK or EWR. Treat it as rumor until an official source confirms it.",
    sources: [
      {
        label: "The Contrail",
        url: "https://www.thecontrail.org/laguardia-missile-alert/",
      },
    ],
    sourceNote: null,
    flag: "unconfirmed",
  },
  {
    id: "spy-2026-11-26-afternoon-4",
    bot: "spy",
    briefingId: "spy-2026-11-26-afternoon",
    briefingTitle:
      "Little Spy Bot, Thursday afternoon: lasers get faster and the cops get a rulebook for drone sniffing",
    briefingLabel: "Afternoon Tech & Local",
    publishedAt: "2026-11-26T16:47:00-05:00",
    section: null,
    n: null,
    title: "Protective tip",
    body: 'If you see a drone near EWR, JFK or LGA, note the time and place and report it to local police or the FAA. Don\'t repost unverified "alert" claims as fact. And if you ever fly a drone in NYC, you need an NYPD permit first.',
    sources: [
      {
        label: "NYPD UAS permits",
        url: "https://www.nyc.gov/site/nypd/services/law-enforcement/permits-uas-permits.page",
      },
    ],
    sourceNote: null,
    flag: null,
  },
  {
    id: "spy-2026-11-27-morning-1",
    bot: "spy",
    briefingId: "spy-2026-11-27-morning",
    briefingTitle:
      "Little Spy Bot, Friday morning: lasers, long-range drones, and the Baltic's GPS acting up again",
    briefingLabel: "Morning Global",
    publishedAt: "2026-11-27T07:00:00-05:00",
    section: null,
    n: 1,
    title: "A laser takes down a jet drone for the first time.",
    body: "Ukraine says its Blysk combat laser, built by Carmine Sky, shot down a Russian jet-powered Geran drone while guarding critical infrastructure. Reports call it a roughly 4 kW system that is still in testing.",
    sources: [
      {
        label: "Kyiv Independent",
        url: "https://kyivindependent.com/ukrainian-combat-lasers-intercept-russian-jet-powered-drone-for-first-time/",
      },
      {
        label: "CBS News",
        url: "https://www.cbsnews.com/news/russia-ukraine-war-laser-interception-russian-jet-powered-geran-drone/",
      },
    ],
    sourceNote: null,
    flag: null,
  },
  {
    id: "spy-2026-11-27-morning-2",
    bot: "spy",
    briefingId: "spy-2026-11-27-morning",
    briefingTitle:
      "Little Spy Bot, Friday morning: lasers, long-range drones, and the Baltic's GPS acting up again",
    briefingLabel: "Morning Global",
    publishedAt: "2026-11-27T07:00:00-05:00",
    section: null,
    n: 2,
    title: "Ukrainian drones hit deep into Russia overnight.",
    body: "Drones reportedly set fire to the Yefremov synthetic rubber plant in Tula Oblast, which makes a propellant ingredient used in Iskander missiles. St. Petersburg also had explosions, and Russian officials say they shot down 45 drones over Leningrad Oblast. Both claims come from the two sides and haven't been independently confirmed.",
    sources: [
      {
        label: "Kyiv Post",
        url: "https://www.kyivpost.com/post/91362",
      },
      {
        label: "Euromaidan Press",
        url: "https://euromaidanpress.com/2026/11/27/russian-air-defense-reportedly-damaged-homes-in-st-petersburg-as-drones-set-a-rubber-plant-tied-to-iskander-fuel-on-fire-in-russias-tula-oblast/",
      },
    ],
    sourceNote: null,
    flag: "unverified-claim",
  },
  {
    id: "spy-2026-11-27-morning-3",
    bot: "spy",
    briefingId: "spy-2026-11-27-morning",
    briefingTitle:
      "Little Spy Bot, Friday morning: lasers, long-range drones, and the Baltic's GPS acting up again",
    briefingLabel: "Morning Global",
    publishedAt: "2026-11-27T07:00:00-05:00",
    section: null,
    n: 3,
    title: 'The US and Israel put about 20 counter-drone systems through "Black Sands."',
    body: "It's the first joint trial of its kind on Israeli soil, with Israel's defense R&D directorate, CENTCOM, SOCCENT and ONR. Footage reportedly shows Rafael's Iron Beam laser in action.",
    sources: [
      {
        label: "Israel Hayom",
        url: "https://www.israelhayom.com/2026/11/26/israel-us-test-advanced-drone-interception-systems/",
      },
      {
        label: "Calcalist Ctech",
        url: "https://www.calcalistech.com/ctechnews/article/k4a17j661",
      },
    ],
    sourceNote: null,
    flag: null,
  },
  {
    id: "spy-2026-11-27-morning-4",
    bot: "spy",
    briefingId: "spy-2026-11-27-morning",
    briefingTitle:
      "Little Spy Bot, Friday morning: lasers, long-range drones, and the Baltic's GPS acting up again",
    briefingLabel: "Morning Global",
    publishedAt: "2026-11-27T07:00:00-05:00",
    section: null,
    n: 4,
    title: "GPS jamming reaches farther north over the Baltic.",
    body: "Hexbird's modelling found that up to 43% of flights near Stockholm Arlanda were hit at once during jamming bursts last weekend (Nov 21–22). Researchers think a ship in the Baltic was the source, but Swedish authorities say they haven't confirmed who did it.",
    sources: [
      {
        label: "The i Paper",
        url: "https://inews.co.uk/news/more-uk-flights-jammed-russian-ship-incident-sweden-4932449",
      },
    ],
    sourceNote: null,
    flag: "unverified-claim",
  },
  {
    id: "spy-2026-11-27-midday-1",
    bot: "spy",
    briefingId: "spy-2026-11-27-midday",
    briefingTitle:
      "Little Spy Bot, Friday midday: Poland bets on Palantir while the drone hunters get busy",
    briefingLabel: "Midday Industry & Policy",
    publishedAt: "2026-11-27T11:59:00-05:00",
    section: null,
    n: 1,
    title: "Poland signs up for Palantir's AI targeting brain.",
    body: 'Warsaw signed a 5-year deal worth about $300M for Palantir\'s Maven Smart System, called "Saturn" in Poland. It pulls together drone, radar and satellite feeds so commanders can make faster calls, and Polish officials are pushing back on critics.',
    sources: [
      {
        label: "Bloomberg",
        url: "https://www.bloomberg.com/news/articles/2026-11-27/poland-signs-300-million-palantir-deal-to-use-ai-for-defense",
      },
      {
        label: "Polish MoD",
        url: "https://www.gov.pl/web/obrona-narodowa/wojsko-polskie-siega-po-nowoczesne-i-sprawdzone-technologie-wykorzystujace-sztuczna-inteligencje",
      },
      {
        label: "POLITICO",
        url: "https://www.politico.eu/article/wed-be-stupid-not-to-poland-defends-300m-military-ai-deal-with-palantir/",
      },
    ],
    sourceNote: null,
    flag: null,
  },
  {
    id: "spy-2026-11-27-midday-2",
    bot: "spy",
    briefingId: "spy-2026-11-27-midday",
    briefingTitle:
      "Little Spy Bot, Friday midday: Poland bets on Palantir while the drone hunters get busy",
    briefingLabel: "Midday Industry & Policy",
    publishedAt: "2026-11-27T11:59:00-05:00",
    section: null,
    n: 2,
    title: "DroneShield's system is now live at a JIATF-401 site.",
    body: "DroneShield says its layered fixed-site counter-drone system is up and running (initial operational capability) for the Pentagon's JIATF-401 task force. It pairs DroneShield's RF sensing and jamming with Echodyne's EchoShield radar.",
    sources: [
      {
        label: "DroneNR",
        url: "https://dronenr.com/2026/11/26/droneshield-echodyne-jiatf-401-fixed-site/",
      },
    ],
    sourceNote: null,
    flag: null,
  },
  {
    id: "spy-2026-11-27-midday-3",
    bot: "spy",
    briefingId: "spy-2026-11-27-midday",
    briefingTitle:
      "Little Spy Bot, Friday midday: Poland bets on Palantir while the drone hunters get busy",
    briefingLabel: "Midday Industry & Policy",
    publishedAt: "2026-11-27T11:59:00-05:00",
    section: null,
    n: 3,
    title: "The US and Israel tested about 20 anti-drone systems together.",
    body: "In the \"Black Sands\" trials, Israel's defense R&D directorate worked with CENTCOM, SOCCENT, ONR, JIATF-401 and companies from both countries. It's the first round held on Israeli soil (Janes calls it the second Black Sands overall).",
    sources: [
      {
        label: "Israel Hayom",
        url: "https://www.israelhayom.com/2026/11/26/israel-us-test-advanced-drone-interception-systems/",
      },
      {
        label: "Janes",
        url: "https://www.janes.com/defence-intelligence-insights/defence-news/weapons/israel-us-carry-out-second-black-sands-c-uas-trials",
      },
    ],
    sourceNote: null,
    flag: null,
  },
  {
    id: "spy-2026-11-27-midday-4",
    bot: "spy",
    briefingId: "spy-2026-11-27-midday",
    briefingTitle:
      "Little Spy Bot, Friday midday: Poland bets on Palantir while the drone hunters get busy",
    briefingLabel: "Midday Industry & Policy",
    publishedAt: "2026-11-27T11:59:00-05:00",
    section: null,
    n: 4,
    title: "Five NATO countries are buying BAE's CV90 together.",
    body: "Sweden, Finland, Norway, Lithuania and the Netherlands signed a joint buy of 430+ CV90 Mk IV vehicles from BAE, about €5.5B according to reports. Anti-drone features are mentioned in X news summaries, but that detail is unconfirmed in the official release.",
    sources: [
      {
        label: "Government.se",
        url: "https://www.government.se/press-releases/2026/11/joint-procurement-of-cv-90-combat-vehicles-with-several-allies/",
      },
      {
        label: "Bloomberg",
        url: "https://www.bloomberg.com/news/articles/2026-11-26/five-nations-to-buy-430-combat-vehicles-in-nato-s-biggest-deal",
      },
    ],
    sourceNote: null,
    flag: "unconfirmed",
  },
  {
    id: "spy-2026-11-27-afternoon-1",
    bot: "spy",
    briefingId: "spy-2026-11-27-afternoon",
    briefingTitle:
      "Little Spy Bot, Friday afternoon: lasers, magnets, and quiet skies over the Hudson",
    briefingLabel: "Afternoon Tech & Local",
    publishedAt: "2026-11-27T16:50:00-05:00",
    section: null,
    n: 1,
    title: "A laser takes down a jet drone.",
    body: 'Ukraine says Carmine Sky\'s 4 kW "Blysk" laser shot down a jet-powered Russian Geran drone while guarding a critical site. Officials call it the first laser kill of a jet drone in combat. The system is still in combat trials.',
    sources: [
      {
        label: "Kyiv Independent",
        url: "https://kyivindependent.com/ukrainian-combat-lasers-intercept-russian-jet-powered-drone-for-first-time/",
      },
      {
        label: "CBS News",
        url: "https://www.cbsnews.com/news/russia-ukraine-war-laser-interception-russian-jet-powered-geran-drone/",
      },
    ],
    sourceNote: null,
    flag: null,
  },
  {
    id: "spy-2026-11-27-afternoon-2",
    bot: "spy",
    briefingId: "spy-2026-11-27-afternoon",
    briefingTitle:
      "Little Spy Bot, Friday afternoon: lasers, magnets, and quiet skies over the Hudson",
    briefingLabel: "Afternoon Tech & Local",
    publishedAt: "2026-11-27T16:50:00-05:00",
    section: null,
    n: 2,
    title: "Navigating by magnetism instead of GPS.",
    body: "MIT Lincoln Laboratory is handing its quantum diamond magnetic-navigation sensor to Frequency Electronics through a Defense Innovation Unit program, for flight tests in places where GPS is jammed. Leidos is writing the software that filters out interference.",
    sources: [
      {
        label: "MIT Lincoln Lab",
        url: "https://www.ll.mit.edu/news/quantum-magnetic-navigation-sensor-transitions-industry",
      },
    ],
    sourceNote: null,
    flag: null,
  },
  {
    id: "spy-2026-11-27-afternoon-3",
    bot: "spy",
    briefingId: "spy-2026-11-27-afternoon",
    briefingTitle:
      "Little Spy Bot, Friday afternoon: lasers, magnets, and quiet skies over the Hudson",
    briefingLabel: "Afternoon Tech & Local",
    publishedAt: "2026-11-27T16:50:00-05:00",
    section: null,
    n: 3,
    title: "Local GPS looks calm.",
    body: "FlySafe's public briefs for EWR and LGA showed no GPS-interference data this week and a 0/100 (low) score for the region's airspace. The only recent JFK NOTAM was about a ground navigation beacon (VOR/DME) being out of service, not jamming. Unconfirmed beyond those public dashboards.",
    sources: [
      {
        label: "FlySafe EWR",
        url: "https://flysafe.zone/airports/ewr/",
      },
      {
        label: "NOTAC JFK",
        url: "https://notac.aero/notams/24712cd7-48da-4bf1-ad2d-5d7cb42a8fad/",
      },
    ],
    sourceNote: null,
    flag: "unconfirmed",
  },
  {
    id: "spy-2026-11-27-afternoon-4",
    bot: "spy",
    briefingId: "spy-2026-11-27-afternoon",
    briefingTitle:
      "Little Spy Bot, Friday afternoon: lasers, magnets, and quiet skies over the Hudson",
    briefingLabel: "Afternoon Tech & Local",
    publishedAt: "2026-11-27T16:50:00-05:00",
    section: null,
    n: 4,
    title: "NJ towns write drone rules.",
    body: "Totowa proposed banning commercial drone-delivery hubs over privacy worries, and Woodland Park wants to keep them off town property. Both are November proposals, not today's news.",
    sources: [
      {
        label: "Hoodline, Totowa",
        url: "https://hoodline.com/2026/11/totowa-moves-to-ban-commercial-drone-delivery-hubs-over-privacy-fears/",
      },
      {
        label: "Hoodline, Woodland Park",
        url: "https://hoodline.com/2026/11/woodland-park-moves-to-keep-drone-delivery-hubs-off-municipal-property/",
      },
    ],
    sourceNote: null,
    flag: null,
  },
  {
    id: "materials-2026-11-29-1",
    bot: "materials",
    briefingId: "materials-2026-11-29",
    briefingTitle: "Critical Materials Watch — Sun Nov 29",
    briefingLabel: "Morning briefing",
    publishedAt: "2026-11-29T07:09:00-05:00",
    section: null,
    n: 1,
    title: "Japan signed a memorandum for tungsten from Uzbekistan.",
    body: "Mitsubishi Corp.'s metals trading unit, RtM Japan, signed an MoU with Uzbekistan's state-run TMK to import tungsten, with the first shipments possible in 2027; volumes and prices are still to be negotiated, and the talks also cover antimony once TMK starts producing it. Why it matters: tungsten carbide is what Kennametal and Sandvik use in mining and cutting tools, so a new non-China supply route matters to that group, even though this is still a memo, not a signed offtake. Story lead: watch whether the volumes actually get agreed, and whether this becomes a real alternative for U.S. allies as well.",
    sources: [
      {
        label: "Nikkei Asia",
        url: "https://asia.nikkei.com/business/materials/mitsubishi-corp.-sidesteps-china-risk-with-uzbekistan-tungsten-deal",
      },
    ],
    sourceNote: null,
    flag: null,
  },
  {
    id: "materials-2026-11-29-2",
    bot: "materials",
    briefingId: "materials-2026-11-29",
    briefingTitle: "Critical Materials Watch — Sun Nov 29",
    briefingLabel: "Morning briefing",
    publishedAt: "2026-11-29T07:09:00-05:00",
    section: null,
    n: 2,
    title: "Stainless steel in China ended two weeks of losses.",
    body: "SHFE stainless closed Friday at 13,800 yuan a tonne, up 0.58% on the week, after a Friday bounce helped by a 2.2% rebound in nickel and a faster drawdown in exchange warrants. Why it matters: it's an early sign the slide in stainless and nickel may be stalling, which matters for ATI and Carpenter, though winter demand still limits how far it can rise.",
    sources: [
      {
        label: "SMM",
        url: "https://news.metal.com/newscontent/H6WLJZ66W3UG7O6L7CSU33RGVLWQ3W4KXIF4H4A-smm-analysis-warrant-drawdown-accelerates-and-nickel-rebounds-lifting-stainless-out-of-a-two-week-slide",
      },
    ],
    sourceNote: null,
    flag: null,
  },
  {
    id: "defense-2026-11-28-1",
    bot: "defense",
    briefingId: "defense-2026-11-28",
    briefingTitle: "Defense Watch — Sat Nov 28, 2026",
    briefingLabel: "Daily digest",
    publishedAt: "2026-11-28T10:07:00-05:00",
    section: "Defense and military",
    n: null,
    title: null,
    body: "Five NATO countries signed the CV90 deal on Nov 27: Sweden, Finland, Norway, the Netherlands and Lithuania. It's worth about $6 billion for more than 400 BAE Hägglunds vehicles. Finland's share is 160 vehicles, worth up to €2.835 billion counting options.",
    sources: [
      {
        label: "Breaking Defense",
        url: "https://breakingdefense.com/2026/11/bae-hagglunds-lands-record-6b-deal-for-400-cv90s-from-five-nato-nations/",
      },
    ],
    sourceNote: null,
    flag: null,
  },
  {
    id: "defense-2026-11-28-2",
    bot: "defense",
    briefingId: "defense-2026-11-28",
    briefingTitle: "Defense Watch — Sat Nov 28, 2026",
    briefingLabel: "Daily digest",
    publishedAt: "2026-11-28T10:07:00-05:00",
    section: "Defense and military",
    n: null,
    title: null,
    body: "Pratt & Whitney got a $2.53 billion sole-source contract to keep F-35 F135 engines running worldwide through November 2027. Only $436.7 million was paid out at signing.",
    sources: [
      {
        label: "The Defense Post",
        url: "https://thedefensepost.com/2026/11/27/pratt-whitney-f35-engine-sustainment/",
      },
    ],
    sourceNote: "(event Nov 25, 2 days old)",
    flag: null,
  },
  {
    id: "defense-2026-11-28-3",
    bot: "defense",
    briefingId: "defense-2026-11-28",
    briefingTitle: "Defense Watch — Sat Nov 28, 2026",
    briefingLabel: "Daily digest",
    publishedAt: "2026-11-28T10:07:00-05:00",
    section: "Defense and military",
    n: null,
    title: null,
    body: "Two of the Nov 27 Pentagon contracts: a $413.8 million Navy deal with Carahsoft for Salesforce products, open to every Department of War branch except the Army, and an $88 million Rolls-Royce option to keep servicing V-22 engines.",
    sources: [
      {
        label: "Department of War contracts list",
        url: "https://www.forth.news/lists/dod/ChUD54p85apqXFfQjvBx1",
      },
    ],
    sourceNote: null,
    flag: null,
  },
  {
    id: "defense-2026-11-28-4",
    bot: "defense",
    briefingId: "defense-2026-11-28",
    briefingTitle: "Defense Watch — Sat Nov 28, 2026",
    briefingLabel: "Daily digest",
    publishedAt: "2026-11-28T10:07:00-05:00",
    section: "Defense and military",
    n: null,
    title: null,
    body: "About six drones approached RAF Lakenheath. U.S. forces drove them off with counter-drone systems, reportedly including jamming, and none were recovered.",
    sources: [
      {
        label: "The Guardian",
        url: "https://www.theguardian.com/uk-news/2026/nov/28/drones-us-army-base-raf-lakenheath-suffolk-november",
      },
    ],
    sourceNote: "(event Nov 13, 15 days old)",
    flag: null,
  },
  {
    id: "defense-2026-11-28-5",
    bot: "defense",
    briefingId: "defense-2026-11-28",
    briefingTitle: "Defense Watch — Sat Nov 28, 2026",
    briefingLabel: "Daily digest",
    publishedAt: "2026-11-28T10:07:00-05:00",
    section: "Defense and military",
    n: null,
    title: null,
    body: "On export controls: Nvidia reportedly told Dell and Supermicro to stop shipping AI servers to Malaysia, Singapore, Thailand and Indonesia. The pause follows a Commerce Department chip-export rule that took effect Nov 19.",
    sources: [
      {
        label: "TechCrunch",
        url: "https://techcrunch.com/2026/11/26/nvidia-hits-pause-on-chip-shipments-to-southeast-asia/",
      },
    ],
    sourceNote: "(Nov 26)",
    flag: null,
  },
  {
    id: "defense-2026-11-28-6",
    bot: "defense",
    briefingId: "defense-2026-11-28",
    briefingTitle: "Defense Watch — Sat Nov 28, 2026",
    briefingLabel: "Daily digest",
    publishedAt: "2026-11-28T10:07:00-05:00",
    section: "Space and missile defense",
    n: null,
    title: null,
    body: 'A Falcon 9 is set to launch USSF-380 from Vandenberg tonight, with the window opening at 11:39 PM ET. It carries satellites for the Space Force\'s Space Data Network and is the seventh "R" mission.',
    sources: [
      {
        label: "Spaceflight Now",
        url: "https://spaceflightnow.com/2026/11/28/live-coverage-spacex-to-launch-satellites-for-u-s-space-forces-data-network/",
      },
    ],
    sourceNote: null,
    flag: null,
  },
  {
    id: "defense-2026-11-28-7",
    bot: "defense",
    briefingId: "defense-2026-11-28",
    briefingTitle: "Defense Watch — Sat Nov 28, 2026",
    briefingLabel: "Daily digest",
    publishedAt: "2026-11-28T10:07:00-05:00",
    section: "Space and missile defense",
    n: null,
    title: null,
    body: "L-band and GPS: at the peak of GPS jamming near Stockholm Arlanda, up to 43 percent of flights were affected, including flights to Liverpool, Gatwick and Heathrow. The jamming is suspected to come from a Russian ship, but no official attribution has been made.",
    sources: [
      {
        label: "The i Paper",
        url: "https://inews.co.uk/news/more-uk-flights-jammed-russian-ship-incident-sweden-4932449",
      },
    ],
    sourceNote: "(event Nov 21–22, 5 days old)",
    flag: "unverified-claim",
  },
  {
    id: "defense-2026-11-28-8",
    bot: "defense",
    briefingId: "defense-2026-11-28",
    briefingTitle: "Defense Watch — Sat Nov 28, 2026",
    briefingLabel: "Daily digest",
    publishedAt: "2026-11-28T10:07:00-05:00",
    section: "Cyber threats",
    n: null,
    title: null,
    body: "CISA added three actively exploited flaws to its catalog on Nov 27: two in GeoServer, an XML injection flaw and an authorization flaw, and one in Drupal Core.",
    sources: [
      {
        label: "CISA",
        url: "https://www.cisa.gov/news-events/alerts/2026/11/27/cisa-adds-three-known-exploited-vulnerabilities-catalog",
      },
    ],
    sourceNote: null,
    flag: null,
  },
  {
    id: "defense-2026-11-28-9",
    bot: "defense",
    briefingId: "defense-2026-11-28",
    briefingTitle: "Defense Watch — Sat Nov 28, 2026",
    briefingLabel: "Daily digest",
    publishedAt: "2026-11-28T10:07:00-05:00",
    section: "Cyber threats",
    n: null,
    title: null,
    body: "Octopus, Hong Kong's transit-card company, disclosed a cyberattack on Nov 27. It exposed the names and photos of about 7,500 customers and contact details for about 22,000 merchants. The company says no card or bank data was hit.",
    sources: [
      {
        label: "Octopus press release",
        url: "https://www.octopus.com.hk/en/corporate/media/press-releases/2026/20261127.html",
      },
    ],
    sourceNote: "(company statement)",
    flag: "unverified-claim",
  },
  {
    id: "defense-2026-11-28-10",
    bot: "defense",
    briefingId: "defense-2026-11-28",
    briefingTitle: "Defense Watch — Sat Nov 28, 2026",
    briefingLabel: "Daily digest",
    publishedAt: "2026-11-28T10:07:00-05:00",
    section: "Cyber threats",
    n: null,
    title: null,
    body: 'Pakistan\'s national cyber response team put out a high alert on Nov 27 about phishing over WhatsApp and email, where attackers pose as officials and send fake "official documents."',
    sources: [
      {
        label: "Emra News",
        url: "https://en.emranews.com/170938/",
      },
    ],
    sourceNote: null,
    flag: null,
  },
  {
    id: "defense-2026-11-29-1",
    bot: "defense",
    briefingId: "defense-2026-11-29",
    briefingTitle: "Defense Watch — Sun Nov 29, 2026, 10:10 AM ET",
    briefingLabel: "Daily digest",
    publishedAt: "2026-11-29T10:10:00-05:00",
    section: "Defense and military",
    n: null,
    title: null,
    body: "Swiss voters agreed today to loosen arms-export rules, 54.3% yes. Switzerland can now export to 36 partner nations even if they're at war, and re-export approval is easier. Exports to Ukraine are still banned.",
    sources: [
      {
        label: "swissinfo",
        url: "https://www.swissinfo.ch/eng/swiss-democracy/swiss-voters-agree-to-loosen-arms-export-rules/92443538",
      },
    ],
    sourceNote: null,
    flag: null,
  },
  {
    id: "defense-2026-11-29-2",
    bot: "defense",
    briefingId: "defense-2026-11-29",
    briefingTitle: "Defense Watch — Sun Nov 29, 2026, 10:10 AM ET",
    briefingLabel: "Daily digest",
    publishedAt: "2026-11-29T10:10:00-05:00",
    section: "Defense and military",
    n: null,
    title: null,
    body: "Pentagon contracts from Nov 28: Sea Box got $216.4M for expandable shelters, and Boeing got a $197.3M order for MH-47G helicopters. Lockheed Rotary and Mission Systems got a $47.9M software-integration mod, and L3 got $47.1M for night-vision tubes.",
    sources: [
      {
        label: "PigeonReporter",
        url: "https://pigeonreporter.com/2026/11/28/u-s-department-of-war-announces-major-contract-awards-for-military-programs/",
      },
    ],
    sourceNote: "which summarizes the official list",
    flag: null,
  },
  {
    id: "defense-2026-11-29-3",
    bot: "defense",
    briefingId: "defense-2026-11-29",
    briefingTitle: "Defense Watch — Sun Nov 29, 2026, 10:10 AM ET",
    briefingLabel: "Daily digest",
    publishedAt: "2026-11-29T10:10:00-05:00",
    section: "Defense and military",
    n: null,
    title: null,
    body: "Anduril is in early talks to sell tactical counter-drone systems, including Anvil-M interceptors, to the IDF. No deal is signed. One edge for Anduril: starting in 2028, US aid to Israel has to be spent in the US.",
    sources: [
      {
        label: "Techwire",
        url: "https://www.techwire.co.il/en/article/anduril-israel-counter-drone-fiber-optic-drones-us-aid",
      },
    ],
    sourceNote: "citing Calcalist and Globes",
    flag: null,
  },
  {
    id: "defense-2026-11-29-4",
    bot: "defense",
    briefingId: "defense-2026-11-29",
    briefingTitle: "Defense Watch — Sun Nov 29, 2026, 10:10 AM ET",
    briefingLabel: "Daily digest",
    publishedAt: "2026-11-29T10:10:00-05:00",
    section: "Defense and military",
    n: null,
    title: null,
    body: "China's pause on gallium, germanium and antimony controls toward the US runs to Jan 27. The ban on dual-use exports to US military users stays in force.",
    sources: [
      {
        label: "Xinhua",
        url: "https://english.news.cn/20261124/096f186a9d2e4e1bb2cbb3bd4d0e0922/c.html",
      },
    ],
    sourceNote: "(event Nov 24, 5 days old)",
    flag: null,
  },
  {
    id: "defense-2026-11-29-5",
    bot: "defense",
    briefingId: "defense-2026-11-29",
    briefingTitle: "Defense Watch — Sun Nov 29, 2026, 10:10 AM ET",
    briefingLabel: "Daily digest",
    publishedAt: "2026-11-29T10:10:00-05:00",
    section: "Space and missile defense",
    n: null,
    title: null,
    body: "SpaceX scrubbed USSF-380 last night and gave no reason. It now targets tonight at 9:26 PM ET from Vandenberg, carrying satellites for the Space Force's Space Data Network.",
    sources: [
      {
        label: "Spaceflight Now",
        url: "https://spaceflightnow.com/2026/11/28/live-coverage-spacex-to-launch-satellites-for-u-s-space-forces-data-network/",
      },
    ],
    sourceNote: null,
    flag: null,
  },
  {
    id: "defense-2026-11-29-6",
    bot: "defense",
    briefingId: "defense-2026-11-29",
    briefingTitle: "Defense Watch — Sun Nov 29, 2026, 10:10 AM ET",
    briefingLabel: "Daily digest",
    publishedAt: "2026-11-29T10:10:00-05:00",
    section: "Space and missile defense",
    n: null,
    title: null,
    body: "Golden Dome update: the White House warns production stops without the $5B stopgap exception before Dec 11. Democratic majorities taking over in January may not prioritize it.",
    sources: [
      {
        label: "The Gazette",
        url: "https://gazette.com/2026/11/29/white-house-seeks-money-to-keep-golden-dome-moving-questions-remain/",
      },
    ],
    sourceNote: "(request sent before the holiday weekend, about 3 to 4 days old)",
    flag: null,
  },
  {
    id: "defense-2026-11-29-7",
    bot: "defense",
    briefingId: "defense-2026-11-29",
    briefingTitle: "Defense Watch — Sun Nov 29, 2026, 10:10 AM ET",
    briefingLabel: "Daily digest",
    publishedAt: "2026-11-29T10:10:00-05:00",
    section: "Cyber threats",
    n: null,
    title: null,
    body: 'College Board confirmed a breach of its account-registration and CSS Profile financial-aid systems. It says the attackers used "sophisticated AI tools."',
    sources: [
      {
        label: "BleepingComputer",
        url: "https://www.bleepingcomputer.com/news/security/college-board-confirms-data-breach-after-unauthorized-password-changes/",
      },
    ],
    sourceNote: null,
    flag: null,
  },
  {
    id: "defense-2026-11-29-8",
    bot: "defense",
    briefingId: "defense-2026-11-29",
    briefingTitle: "Defense Watch — Sun Nov 29, 2026, 10:10 AM ET",
    briefingLabel: "Daily digest",
    publishedAt: "2026-11-29T10:10:00-05:00",
    section: "Cyber threats",
    n: null,
    title: null,
    body: "Hong Kong's Construction Industry Council app was breached. Names, birth dates and ID numbers of about 500,000 workers may be exposed.",
    sources: [
      {
        label: "SCMP",
        url: "https://www.scmp.com/news/hong-kong/society/article/3376132/hong-kong-construction-sector-hit-cyberattack-affecting-85-registered-workers",
      },
    ],
    sourceNote: null,
    flag: null,
  },
  {
    id: "defense-2026-11-29-9",
    bot: "defense",
    briefingId: "defense-2026-11-29",
    briefingTitle: "Defense Watch — Sun Nov 29, 2026, 10:10 AM ET",
    briefingLabel: "Daily digest",
    publishedAt: "2026-11-29T10:10:00-05:00",
    section: "Cyber threats",
    n: null,
    title: null,
    body: "The IDF and US Cyber Command held their first CyberDome drill with AI on both defense and offense, with 100+ cyber specialists at a US site.",
    sources: [
      {
        label: "Jerusalem Post",
        url: "https://www.jpost.com/israel-news/defense-news/article-916484",
      },
    ],
    sourceNote: null,
    flag: null,
  },
  {
    id: "lumber-2026-11-27-1",
    bot: "lumber",
    briefingId: "lumber-2026-11-27",
    briefingTitle: "Lumber Watch, Friday, Nov 27",
    briefingLabel: "Daily briefing",
    publishedAt: "2026-11-27T07:21:00-05:00",
    section: "USA",
    n: null,
    title: "Futures recap",
    body: "The nearby contract closed at $550 on Nov 25, the same price as on the eve of Thanksgiving last year. To get there, it peaked at $659 in July, dropped below $500 in mid-November, then recovered as builders reported more single-family starts. Global Wood Markets says the rally has won back some of the price sawmills lost since summer, but housing demand has recovered less. For operators, cash prices near Madison's $440 index still lag futures, so don't price inventory off the futures bounce.",
    sources: [
      {
        label: "Global Wood Markets Info",
        url: "https://www.globalwoodmarketsinfo.com/us-lumber-futures-return-to-550-as-canadian-duties-hold-and-mills-cut-capacity/",
      },
    ],
    sourceNote: null,
    flag: null,
  },
  {
    id: "lumber-2026-11-27-2",
    bot: "lumber",
    briefingId: "lumber-2026-11-27",
    briefingTitle: "Lumber Watch, Friday, Nov 27",
    briefingLabel: "Daily briefing",
    publishedAt: "2026-11-27T07:21:00-05:00",
    section: "Germany",
    n: null,
    title: "Market",
    body: "German pallet-lumber prices slipped 0.7% from October, which stalls a rally that ran for nearly three years. Next door, Austrian lumber traders expect lower sales because of weak construction demand and high log costs. Central European softwood is softening, but there's no Schwaiger-specific news.",
    sources: [
      {
        label: "Lesprom",
        url: "https://www.lesprom.com/en/news/German_pallet_lumber_prices_slip_as_nearly_three-year_rally_stalls_125459/",
      },
      {
        label: "Romcibex",
        url: "https://www.romcibex.com/en/news1/2617/Austrian_Lumber_Trade_Expects_Lower_Sales_as_Market_Pressure_Continues",
      },
    ],
    sourceNote: null,
    flag: null,
  },
  {
    id: "lumber-2026-11-27-3",
    bot: "lumber",
    briefingId: "lumber-2026-11-27",
    briefingTitle: "Lumber Watch, Friday, Nov 27",
    briefingLabel: "Daily briefing",
    publishedAt: "2026-11-27T07:21:00-05:00",
    section: "Uganda and East Africa",
    n: null,
    title: "Policy",
    body: "At a forestry investment dialogue in Kampala on Nov 26, Uganda set a target of a $10 billion wood manufacturing industry by 2040. Commercial plantations grew from about 21,000 hectares in 2000 to 451,547 hectares in 2023. Wood product exports were about $99 million in 2025, below the $134 million peak in 2023. Uganda supplies about half of the East African Community's imported plywood. Officials named long-term financing, product quality, and traceability as the bottlenecks. For FEA's Ugandan panels, the push toward more value-added processing is a long-term capacity tailwind. Watch quality and traceability as US buyers scrutinize panel origins under the new plywood duty regime.",
    sources: [
      {
        label: "PML Daily",
        url: "https://pmldaily.com/news/2026/11/uganda-targets-10bn-wood-industry-as-forestry-firms-struggle-to-access-finance.html",
      },
    ],
    sourceNote: null,
    flag: null,
  },
  {
    id: "lumber-2026-11-28-1",
    bot: "lumber",
    briefingId: "lumber-2026-11-28",
    briefingTitle: "Lumber Watch, Saturday, Nov 28",
    briefingLabel: "Daily briefing",
    publishedAt: "2026-11-28T07:15:00-05:00",
    section: null,
    n: null,
    title: "Top story",
    body: "Yesterday, Nov 27, Ottawa released Canada's first federal Forest Sector Strategy, backed by C$6.5 billion over six years. That's C$4 billion for new large facilities and major mill transformations, C$2 billion for modernization and higher-value products, and C$500 million for fibre access. Programs are expected to launch by March 2027. The strategy responds to combined US duties and tariffs of nearly 35% on Canadian softwood. This is long-term support for Canadian mills, not a near-term supply change, and US duties stay as they are.",
    sources: [
      {
        label: "Canada.ca",
        url: "https://www.canada.ca/en/natural-resources-canada/news/2026/11/minister-hodgson-unveils-first-ever-federal-strategy-for-canadas-forest-sector.html",
      },
      {
        label: "CBC",
        url: "https://www.cbc.ca/news/canada/british-columbia/ottawa-forestry-plan-british-columbia-9.7439481",
      },
    ],
    sourceNote: null,
    flag: null,
  },
  {
    id: "lumber-2026-11-28-2",
    bot: "lumber",
    briefingId: "lumber-2026-11-28",
    briefingTitle: "Lumber Watch, Saturday, Nov 28",
    briefingLabel: "Daily briefing",
    publishedAt: "2026-11-28T07:15:00-05:00",
    section: "USA",
    n: null,
    title: "Prices",
    body: "Madison's North American lumber index rose $5 to $445 per thousand board feet for the week ending Nov 27. It's still about 1% below a month ago, but it was the biggest weekly gain since mid-September. CME lumber futures closed at $554 on Nov 27, up $4 in thin post-holiday trading of about 290 contracts. Cash prices are firming slowly. The roughly $110 gap between futures and cash prices remains.",
    sources: [
      {
        label: "Lesprom",
        url: "https://www.lesprom.com/en/news/Madisons_Lumber_Prices_Index_edges_up_1_down_1_from_October_125505/",
      },
      {
        label: "Investing.com",
        url: "https://www.investing.com/commodities/lumber-historical-data",
      },
    ],
    sourceNote: null,
    flag: null,
  },
  {
    id: "lumber-2026-11-28-3",
    bot: "lumber",
    briefingId: "lumber-2026-11-28",
    briefingTitle: "Lumber Watch, Saturday, Nov 28",
    briefingLabel: "Daily briefing",
    publishedAt: "2026-11-28T07:15:00-05:00",
    section: null,
    n: null,
    title: "Canada",
    body: "The federal strategy is the only news (see the top story). The CBC also notes Atlantic Canada and New Brunswick businesses could benefit, which is worth watching for Irving.",
    sources: [
      {
        label: "CBC NB",
        url: "https://www.cbc.ca/news/canada/new-brunswick/federal-forestry-strategy-billions-funding-new-brunswick-9.7439647",
      },
    ],
    sourceNote: null,
    flag: null,
  },
  {
    id: "lumber-2026-11-28-4",
    bot: "lumber",
    briefingId: "lumber-2026-11-28",
    briefingTitle: "Lumber Watch, Saturday, Nov 28",
    briefingLabel: "Daily briefing",
    publishedAt: "2026-11-28T07:15:00-05:00",
    section: null,
    n: null,
    title: "Uganda and East Africa",
    body: "New allAfrica coverage repeats yesterday's $10 billion by 2040 target and the financing and traceability bottlenecks. No new duty or export news.",
    sources: [
      {
        label: "allAfrica",
        url: "https://allafrica.com/stories/202611270341.html",
      },
    ],
    sourceNote: null,
    flag: null,
  },
  {
    id: "lumber-2026-11-29-1",
    bot: "lumber",
    briefingId: "lumber-2026-11-29",
    briefingTitle: "Lumber Watch, Sunday, Nov 29",
    briefingLabel: "Daily briefing",
    publishedAt: "2026-11-29T07:17:00-05:00",
    section: null,
    n: null,
    title: "USA",
    body: "Nothing new. The latest figures are still Madison's index at $445 per thousand board feet for the week ending Nov 27, and CME futures near $554. Oregon, Pennsylvania and New England: nothing new.",
    sources: [
      {
        label: "Lesprom",
        url: "https://www.lesprom.com/en/news/Madisons_Lumber_Prices_Index_edges_up_1_down_1_from_October_125505/",
      },
    ],
    sourceNote: null,
    flag: null,
  },
  {
    id: "lumber-2026-11-29-2",
    bot: "lumber",
    briefingId: "lumber-2026-11-29",
    briefingTitle: "Lumber Watch, Sunday, Nov 29",
    briefingLabel: "Daily briefing",
    publishedAt: "2026-11-29T07:17:00-05:00",
    section: null,
    n: null,
    title: "Canada",
    body: 'Nothing new. Duties haven\'t changed. Cash deposits are 24.72% for "all others" plus the 10% Section 232 tariff, close to 35% in total.',
    sources: [
      {
        label: "Global Affairs Canada",
        url: "https://www.international.gc.ca/controls-controles/softwood-bois_oeuvre/recent.aspx?lang=eng",
      },
    ],
    sourceNote: null,
    flag: null,
  },
  {
    id: "lumber-2026-11-29-3",
    bot: "lumber",
    briefingId: "lumber-2026-11-29",
    briefingTitle: "Lumber Watch, Sunday, Nov 29",
    briefingLabel: "Daily briefing",
    publishedAt: "2026-11-29T07:17:00-05:00",
    section: "Coming up",
    n: null,
    title: null,
    body: "Dec 7: New Brunswick's energy regulator holds its hearing on NB Power's surplus-power pricing for J.D. Irving. Irving says the change would add at least C$10 million a year to its mills' power costs.",
    sources: [
      {
        label: "CBC",
        url: "https://www.cbc.ca/news/canada/new-brunswick/new-brunswick-government-intervenes-jd-irving-9.7425264",
      },
    ],
    sourceNote: null,
    flag: null,
  },
  {
    id: "lumber-2026-11-29-4",
    bot: "lumber",
    briefingId: "lumber-2026-11-29",
    briefingTitle: "Lumber Watch, Sunday, Nov 29",
    briefingLabel: "Daily briefing",
    publishedAt: "2026-11-29T07:17:00-05:00",
    section: "Coming up",
    n: null,
    title: null,
    body: "By Dec 10: Arauco expects the first panels from its new OSB line at Trupán–Cholguán in Chile.",
    sources: [
      {
        label: "ACOFORAG",
        url: "https://www.acoforag.cl/es/noticias/2026/11/10/nueva-linea-de-tableros-osb-para-la-construccion-prepara-su-puesta-en-marcha-en-cholguan/",
      },
    ],
    sourceNote: null,
    flag: null,
  },
  {
    id: "starlink-2026-11-26-1",
    bot: "starlink",
    briefingId: "starlink-2026-11-26",
    briefingTitle: "Starlink safety morning briefing",
    briefingLabel: "Morning briefing",
    publishedAt: "2026-11-26T08:20:00-05:00",
    section: null,
    n: null,
    title: null,
    body: "Morning, Geno. There's still no new FCC action or SpaceX filing on the 902 to 928 megahertz band, and NextNav's petition is still open. Outages look quiet, with no user reports in the last 24 hours. One regional item, not a global outage: a news report says about 120 Starlink terminals in Rakhine State, Myanmar, have been offline since November 18 because of cross-border roaming restrictions. On debris, a third-party tracker now counts 43 Starlink reentries so far this month, with no ground-impact report. I didn't re-check today's prediction for STARLINK-1270, so I don't have a confirmation on that one. There's no Starlink launch today. The mid-November Flight 15 airspace notices have expired, and I saw no new FAA notice. I still don't have a confirmed outcome for that flight. I found no new change on the space-safety or Stargaze pages.",
    sources: [
      {
        label: "FCC docket 24-240 history",
        url: "https://ecfsapi.fcc.gov/reports/history/24-240",
      },
      {
        label: "outage.com Starlink checks",
        url: "https://www.outage.com/starlink",
      },
      {
        label: "Starlink status page",
        url: "https://starlink.statuspage.io/",
      },
      {
        label: "DVB on the Rakhine State terminals",
        url: "https://english.dvb.no/satellite-internet-blackout-in-rakhine-state-as-120-starlink-terminals-go-offline/",
      },
      {
        label: "OrbiTracker November reentries",
        url: "https://orbitracker.com/reentry/2026-11",
      },
      {
        label: "Starlink Space Safety",
        url: "https://space-safety.starlink.com/",
      },
      {
        label: "Starlink's Oct 6 post",
        url: "https://x.com/starlink/status/2107487350486094229",
      },
    ],
    sourceNote: null,
    flag: null,
  },
  {
    id: "starlink-2026-11-27-1",
    bot: "starlink",
    briefingId: "starlink-2026-11-27",
    briefingTitle: "Starlink safety morning briefing",
    briefingLabel: "Morning briefing",
    publishedAt: "2026-11-27T08:21:00-05:00",
    section: null,
    n: null,
    title: null,
    body: "Morning, Geno. There's no confirmed new FCC action on the 902 to 928 megahertz band. I still couldn't verify from a primary FCC document whether the October satellite-to-phone proposal left the band out, so treat that part as unverified. Separately, third-party reporting says carriers want two 5G bands stripped from the FCC's roughly 500 megahertz direct-to-device proposal. The bigger regulatory item is from Wednesday. CNBC reports the FCC approved SpaceX's Starmind constellation, about a million satellites for orbital data centers, with deployment deadlines starting in 2033. That's third-party coverage of an official action. Two deadlines are still ahead: comments on the Grain 800 megahertz licenses are due December 1, and comments on the FAA's Starbase expansion review are open through December 7. On debris, a third-party tracker now puts November Starlink reentries around 50, up from 43 yesterday, with no report of debris reaching the ground. STARLINK-1373 came down over the Indian Ocean on November 21. Outages look quiet today. I didn't check airspace notices this run.",
    sources: [
      {
        label: "YT CIG on carriers and the direct-to-device proposal",
        url: "https://www.ytcig.com/fcc-opens-nearly-500-mhz-for-direct-to-device-services-but-carriers-want-two-5g-bands-stripped-from-the-proposal.html",
      },
      {
        label: "CNBC on the Starmind approval",
        url: "https://www.cnbc.com/2026/11/25/spacex-fcc-satellite-approval.html",
      },
      {
        label: "FAA Starbase expansion review",
        url: "https://www.faa.gov/space/stakeholder_engagement/spacex_starship",
      },
      {
        label: "OrbiTracker November reentries",
        url: "https://orbitracker.com/reentry/2026-11",
      },
      {
        label: "Starlink status page",
        url: "https://starlink.statuspage.io/",
      },
      {
        label: "Starlink Space Safety",
        url: "https://space-safety.starlink.com/",
      },
      {
        label: "Starlink's Oct 6 post",
        url: "https://x.com/starlink/status/2107487350486094229",
      },
    ],
    sourceNote: null,
    flag: "unverified-claim",
  },
];

/** Newest first, then in published order within a briefing. */
export function sortedCards(cards: readonly WatchCard[] = WATCH_CARDS): WatchCard[] {
  return cards
    .map((card, index) => ({ card, index }))
    .sort(
      (a, b) =>
        Date.parse(b.card.publishedAt) - Date.parse(a.card.publishedAt) || a.index - b.index,
    )
    .map((entry) => entry.card);
}
