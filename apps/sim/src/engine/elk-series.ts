// SPDX-License-Identifier: MIT
/**
 * ELK waterfall series, ALQ-ELK-WF-01 through ALQ-ELK-WF-10.
 * Domain copy and ground truth follow the December 3, 2026 content spec.
 * Displays are not an authority. The injection record is.
 * Observation and classification only. Synthetic sim units. No transmit.
 */
import { resolveGlossaryEntry } from "@an-alq/emitters";
import {
  blendRecord,
  definitionsDiffer,
  truthByDefinition,
  truthLabel,
  type Blend,
  type FalseDefinition,
  type InjectionRecord,
  type PrimaryClass,
  type TruthWord,
} from "./elk-labels.js";
import { elkLine, type ElkPaint, type SimBand } from "./elk-paint.js";
import { applyGrade, gradeAnswer, type Grade, type Stats, EMPTY_STATS } from "./scoring.js";
import { CLASSIFY_WINDOW_MS, type Difficulty } from "./types.js";

export const ELK_SERIES_BOUNDS = {
  transmits: false,
  operational: false,
  fictional: true,
  figuresAre: "illustrative",
  classifyWindowMs: CLASSIFY_WINDOW_MS,
} as const;

/** Drafted call windows. Left open on purpose. Not an acceptance gate. */
export const ELK_OPEN_ITEMS = [
  "Is ELK an airborne training platform, or a ship, a ground emitter, or only a pack name?",
  "Is the five-emitter suite right: S, X, and L from the basic identification, C for the Doppler lesson, and Q only in the capstone burst?",
  "Should the trainee see an intercept waterfall and a contact picture, with range, Doppler, and angle panes, or should some runs be waterfall-only?",
  "Is the electronic-attack source an off-board training injector, or is ELK itself the jammer platform?",
  "Should RGPO and VGPO stay in the jamming block as scenarios 5 and 6?",
  "Scenario 7 is false_emitter under the emitter default because a false-bearing contact is presented. Scenario 8 is real under that default because inverse-gain creates no contact. Should 8 be false_emitter, or should 7 confirm a counterfeit track?",
  "Pending v1 decisions still apply: masking labeled real, inverse-gain labeled real, chaff and decoys as false_emitter, repeater and transponder as one class, and decision_driver as the blend tie-break.",
  "Should the capstone primary stay spoofed_signature, or should the herd, the range walk, or a VGPO beat be the final driver?",
  "Should a neighbor look-alike also sit in scenario 2, or should the early runs stay clean?",
  "Pass windows are drafted as within two scans of the logged event, and on or before the second main-beam peak for the first detection. They are not locked.",
] as const;

/** Choices the spec leaves to the generator. Recorded, not treated as settled content. */
export const ELK_SCRIPTED_CHOICES = [
  "Scenario 1 victim_outcome is no_track because no scene-track radar is on.",
  "Scenario 4 victim_outcome is track_lost, one of the two outcomes the spec allows the generator to log.",
  "Scenario 6 includes the optional residual cover mask as a secondary injection.",
  "Scenario 7 reply_mechanism is none. The spec says to log it and not to let it change the class.",
  "Scenario 9 victim_outcome is track_on_counterfeit, and the note says a track on real ELK also remains.",
  "Scenario 10 counterfeit_contacts is 7: spoof, four scripted contacts, one range-walk contact, and one false bearing.",
] as const;

export interface ElkCard {
  band: string;
  interval: string;
  width: string;
  inside: string;
  scan: string;
  agility: string;
  mode: string;
}

export interface ElkBearing {
  id: string;
  label: string;
  bearing: number;
  elk: boolean;
}

export interface ElkPanes {
  range: "off" | "steady" | "walk";
  doppler: "off" | "steady" | "walk";
  angle: "off" | "steady" | "split" | "wobble";
  contacts: "off" | "one" | "herd" | "canyon";
  /** Residual wash drawn quieter than scenario 4. */
  quietMask: boolean;
}

export interface ElkFrame {
  paints: readonly ElkPaint[];
  bearings: readonly ElkBearing[];
  panes: ElkPanes;
  card: ElkCard | null;
  phase: string;
  stillRow: number;
}

export type ElkExpectation =
  | { kind: "primary" }
  | { kind: "truth"; definition: FalseDefinition }
  | { kind: "secondaries" }
  | { kind: "literal"; value: string };

export interface ElkChoice {
  id: string;
  label: string;
}

export interface ElkQuestion {
  prompt: string;
  choices: readonly [ElkChoice, ElkChoice, ElkChoice, ElkChoice];
  expects: ElkExpectation;
  frame?: ElkFrame;
}

export interface ModeEvent {
  role: string;
  atScan: number;
  detail: string;
}

export interface ElkScenario {
  id: `ALQ-ELK-WF-${string}`;
  number: number;
  name: string;
  block: string;
  tier: 1 | 2 | 3;
  bands: readonly SimBand[];
  learningGoal: string;
  whatsNew: string;
  libraryEntries: readonly string[];
  tasks: string;
  passCriteria: string;
  displayNotes: string;
  callWindow: string;
  record: InjectionRecord;
  modeEvents: readonly ModeEvent[];
  frame: ElkFrame;
  questions: readonly ElkQuestion[];
}

const ELK_BEARING = 0.36;
const NEIGHBOR_BEARING = 0.72;
const SPOOF_BEARING = 0.88;

const NO_PANES: ElkPanes = {
  range: "off",
  doppler: "off",
  angle: "off",
  contacts: "off",
  quietMask: false,
};

function panes(extra: Partial<ElkPanes> = {}): ElkPanes {
  return { ...NO_PANES, ...extra };
}

function frame(input: {
  paints: readonly ElkPaint[];
  bearings: readonly ElkBearing[];
  phase: string;
  card?: ElkCard | null;
  panes?: ElkPanes;
  stillRow?: number;
}): ElkFrame {
  return {
    paints: input.paints,
    bearings: input.bearings,
    panes: input.panes ?? NO_PANES,
    card: input.card ?? null,
    phase: input.phase,
    stillRow: input.stillRow ?? 64,
  };
}

function mark(id: string, label: string, bearing: number, elk: boolean): ElkBearing {
  return { id, label, bearing, elk };
}

const cardS: ElkCard = {
  band: "S",
  interval: "Long, nearly fixed",
  width: "Long",
  inside: "Unmodulated pulse",
  scan: "Slow circular",
  agility: "None",
  mode: "SEARCH",
};

const cardL: ElkCard = {
  band: "L",
  interval: "Bursty, not a radar train",
  width: "Narrow bursts",
  inside: "Unmodulated burst",
  scan: "None",
  agility: "Frequency hopping",
  mode: "SEARCH, low duty",
};

const cardXTrack: ElkCard = {
  band: "X",
  interval: "Short, high rate",
  width: "Short",
  inside: "Linear chirp",
  scan: "Steady beam",
  agility: "None",
  mode: "TRACK",
};

const cardC: ElkCard = {
  band: "C",
  interval: "Burst interval changes",
  width: "Medium",
  inside: "Coded pulse",
  scan: "Track beam",
  agility: "Small hop set",
  mode: "TRACK",
};

function searchS(): ElkPaint[] {
  return [elkLine("S", "pulse", { scan: "circular", offset: -0.25 })];
}

function paired(): ElkPaint[] {
  return [
    elkLine("S", "pulse", { scan: "circular", offset: -0.25 }),
    elkLine("L", "hop", { duty: "low", scan: "none" }),
  ];
}

function lockRidge(): ElkPaint[] {
  return [
    elkLine("S", "pulse", { scan: "circular", offset: -0.35 }),
    elkLine("S", "pulse", { scan: "circular", offset: 0.4, amp: 0.55 }),
    elkLine("L", "hop", { duty: "low", scan: "none", untilRow: 40 }),
    elkLine("L", "hop", { duty: "high", scan: "none", fromRow: 40 }),
    elkLine("X", "chirp", { scan: "sector", dense: true, untilRow: 40 }),
    elkLine("X", "chirp", { scan: "steady", dense: true, fromRow: 40 }),
  ];
}

function trackSuite(): ElkPaint[] {
  return [
    elkLine("S", "pulse", { scan: "circular", offset: -0.25 }),
    elkLine("X", "chirp", { scan: "steady", dense: true }),
    elkLine("L", "hop", { duty: "high", scan: "none" }),
  ];
}

function fog(): ElkPaint[] {
  return [
    ...trackSuite(),
    elkLine("S", "mask", { fromRow: 36, amp: 0.85 }),
    elkLine("X", "cover", { fromRow: 36, amp: 0.8 }),
  ];
}

function dopplerSuite(): ElkPaint[] {
  return [
    ...trackSuite(),
    elkLine("C", "hop", { duty: "high", scan: "steady", agile: true }),
    elkLine("S", "mask", { fromRow: 50, amp: 0.28 }),
  ];
}

function qBurst(): ElkPaint[] {
  return [
    ...trackSuite(),
    elkLine("C", "hop", { duty: "high", scan: "steady" }),
    elkLine("Q", "pulse", { scan: "conical", dense: true, fromRow: 28, untilRow: 52, amp: 1 }),
  ];
}

function canyon(): ElkPaint[] {
  return [
    elkLine("S", "pulse", { scan: "circular", offset: -0.35 }),
    elkLine("S", "pulse", { scan: "circular", offset: 0.42, amp: 0.5 }),
    elkLine("L", "hop", { duty: "high", scan: "none" }),
    elkLine("X", "chirp", { scan: "steady", dense: true, offset: -0.15 }),
    elkLine("C", "hop", { duty: "high", scan: "steady" }),
    elkLine("Q", "pulse", { scan: "conical", dense: true, fromRow: 18, untilRow: 34 }),
    elkLine("S", "mask", { fromRow: 40, untilRow: 68, amp: 0.7 }),
    elkLine("X", "chirp", { scan: "steady", dense: true, agile: true, offset: 0.45, fromRow: 70 }),
  ];
}

const bearSearch = [mark("elk-s", "ELK-S", ELK_BEARING, true)];
const bearPair = [
  mark("elk-s", "ELK-S", ELK_BEARING, true),
  mark("elk-l", "ELK-L", ELK_BEARING, true),
];
const bearLock = [
  ...bearPair,
  mark("elk-x", "ELK-X", ELK_BEARING, true),
  mark("neighbor", "Neighbor S", NEIGHBOR_BEARING, false),
];
const bearTrack = [
  mark("elk-s", "ELK-S", ELK_BEARING, true),
  mark("elk-x", "ELK-X", ELK_BEARING, true),
  mark("elk-l", "ELK-L", ELK_BEARING, true),
];
const bearC = [...bearTrack, mark("elk-c", "ELK-C", ELK_BEARING, true)];

const firstLight = frame({
  paints: searchS(),
  bearings: bearSearch,
  phase: "One S-band search. Slow circular brightness.",
  card: cardS,
});

const pairedFrame = frame({
  paints: paired(),
  bearings: bearPair,
  phase: "S-band search and a low-duty L-band hop, same bearing.",
  card: cardL,
});

const lockFrame = frame({
  paints: lockRidge(),
  bearings: bearLock,
  phase:
    "Suite on one bearing. A second S-band search sits elsewhere. X-band scan collapses mid-run.",
  card: cardXTrack,
  stillRow: 70,
});

const fogFrame = frame({
  paints: fog(),
  bearings: bearTrack,
  phase: "Clean suite, then a wash over S and X. L-band hops stay at the edge.",
  card: cardXTrack,
  stillRow: 72,
});

const rangeFrame = frame({
  paints: trackSuite(),
  bearings: bearTrack,
  phase: "ELK stays in track. The range pane shows a second return leaving the true range.",
  card: cardXTrack,
  panes: panes({ range: "walk" }),
});

const dopplerFrame = frame({
  paints: dopplerSuite(),
  bearings: bearC,
  phase: "C-band hops on a small set. The velocity pane walks. Residual wash stays quiet.",
  card: cardC,
  panes: panes({ doppler: "walk", quietMask: true }),
  stillRow: 70,
});

const splitFrame = frame({
  paints: trackSuite(),
  bearings: bearTrack,
  phase: "ELK pulse trains stay on their bearing. The angle pane splits a second blip.",
  card: cardXTrack,
  panes: panes({ angle: "split", range: "steady", doppler: "steady" }),
});

const wobbleFrame = frame({
  paints: trackSuite(),
  bearings: bearTrack,
  phase: "One suite, one bearing. The angle trace wobbles and does not split.",
  card: cardXTrack,
  panes: panes({ angle: "wobble" }),
});

const herdFrame = frame({
  paints: trackSuite(),
  bearings: bearTrack,
  phase: "The co-located suite is the consistent set. Extra contacts sit beside it.",
  card: cardXTrack,
  panes: panes({ contacts: "herd" }),
});

const burstFrame = frame({
  paints: qBurst(),
  bearings: [...bearC, mark("elk-q", "ELK-Q", ELK_BEARING, true)],
  phase: "Track suite, then a short high-rate Q-band line that vanishes.",
  card: cardXTrack,
  panes: panes({ contacts: "one" }),
  stillRow: 40,
});

const canyonFrame = frame({
  paints: canyon(),
  bearings: [
    ...bearC,
    mark("elk-q", "ELK-Q", ELK_BEARING, true),
    mark("neighbor", "Neighbor S", NEIGHBOR_BEARING, false),
    mark("spoof", "Agile X copy", SPOOF_BEARING, false),
  ],
  phase: "Full run. Honest ELK is the only co-located S, L, X, C, and short Q set.",
  card: cardXTrack,
  panes: panes({ range: "walk", doppler: "steady", angle: "split", contacts: "canyon" }),
  stillRow: 80,
});

function ask(
  prompt: string,
  choices: readonly [ElkChoice, ElkChoice, ElkChoice, ElkChoice],
  expects: ElkExpectation,
  override?: ElkFrame,
): ElkQuestion {
  return override ? { prompt, choices, expects, frame: override } : { prompt, choices, expects };
}

function choice(id: string, label: string): ElkChoice {
  return { id, label };
}

const WINDOW_PEAK =
  "Draft call window: on or before the second main-beam peak. Not a locked acceptance check.";
const WINDOW_SCANS =
  "Draft call window: within two scans of the logged event. Not a locked acceptance check.";

function controlRecord(
  realSources: number,
  outcome: InjectionRecord["victim_outcome"],
): InjectionRecord {
  return {
    injections: [],
    counterfeit_contacts: 0,
    counterfeit_track_confirmed: false,
    measurement_corrupted: false,
    real_source_count: realSources,
    decision_driver: "none",
    victim_outcome: outcome,
    illustrative_error: "none",
    note: "",
  };
}

export const ELK_SCENARIOS: readonly ElkScenario[] = [
  {
    id: "ALQ-ELK-WF-01",
    number: 1,
    name: "Ridge First Light",
    block: "Detection and classification",
    tier: 1,
    bands: ["S"],
    learningGoal:
      "Detect one clean emitter and read its card: band, a long nearly fixed interval, long pulse width, unmodulated pulse, and a slow circular scan.",
    whatsNew:
      "First scenario. Only the S-band long-range search is on. Do not call the platform yet.",
    libraryEntries: ["S-band long-range search radar, circular-scan variant"],
    tasks:
      "Mark the emitter. Fill the signature card. Do not invent a second emitter and do not declare a platform.",
    passCriteria:
      "The emitter is marked. Band is S. Scan is slow circular. Interval is long and nearly fixed. No second emitter. No platform call.",
    displayNotes:
      "One stable S-band pulse line. Brightness breathes with the slow circular scan. No hopping, no second band, no noise fill.",
    callWindow: WINDOW_PEAK,
    record: controlRecord(1, "no_track"),
    modeEvents: [],
    frame: firstLight,
    questions: [
      ask(
        "How many emitters are in the bracket?",
        [
          choice("one", "One emitter"),
          choice("two", "Two emitters"),
          choice("three", "Three emitters"),
          choice("none", "Noise only"),
        ],
        { kind: "literal", value: "one" },
      ),
      ask(
        "Which training band is that emitter in?",
        [choice("L", "L"), choice("S", "S"), choice("C", "C"), choice("X", "X")],
        { kind: "literal", value: "S" },
      ),
      ask(
        "Which signature card matches the line?",
        [
          choice("slow-circular", "Slow circular scan, long nearly fixed interval"),
          choice("short-chirp", "Short high-rate chirp, sector sweep"),
          choice("hop", "Hopping bursts, no scan"),
          choice("conical", "Very short conical burst"),
        ],
        { kind: "literal", value: "slow-circular" },
      ),
      ask(
        "What platform call is supported?",
        [
          choice("no-platform", "No platform call. One S-band search is not enough."),
          choice("firm-elk", "Firm ELK"),
          choice("neighbor", "Neighbor search only"),
          choice("seeker", "Q-band seeker"),
        ],
        { kind: "literal", value: "no-platform" },
      ),
    ],
  },
  {
    id: "ALQ-ELK-WF-02",
    number: 2,
    name: "Paired Beacons",
    block: "Detection and classification",
    tier: 1,
    bands: ["S", "L"],
    learningGoal:
      "Classify two co-located emitters. Separate a regular search train from a bursty hopping link.",
    whatsNew:
      "The L-band frequency-hopping comms link is added on the same bearing. Still no firm platform call.",
    libraryEntries: [
      "S-band long-range search radar, circular-scan variant",
      "L-band frequency-hopping comms link",
    ],
    tasks:
      "Detect both. Card each. State co-location. A possible suite is allowed. A firm platform call is not.",
    passCriteria:
      "Both emitters are detected. Bands are S and L. The L-band entry is hopping and bursty, not a scanned radar. Co-location is stated. No third emitter.",
    displayNotes:
      "Keep the breathing S-band train. Add short L-band hops that jump across the lane on a low-duty burst, not on the S-band interval. Shared bearing, unlabeled until review.",
    callWindow: WINDOW_SCANS,
    record: controlRecord(2, "track_on_real"),
    modeEvents: [],
    frame: pairedFrame,
    questions: [
      ask(
        "How many emitters are on?",
        [
          choice("one", "One"),
          choice("two", "Two"),
          choice("three", "Three"),
          choice("four", "Four"),
        ],
        { kind: "literal", value: "two" },
      ),
      ask(
        "Which bands are on?",
        [
          choice("S-L", "S and L"),
          choice("S-X", "S and X"),
          choice("L-C", "L and C"),
          choice("X-Q", "X and Q"),
        ],
        { kind: "literal", value: "S-L" },
      ),
      ask(
        "How should the L-band entry be described?",
        [
          choice("hop", "Hopping and bursty. Not a scanned radar."),
          choice("circular", "Slow circular search"),
          choice("track", "Steady fire-control beam"),
          choice("seeker", "Short conical seeker burst"),
        ],
        { kind: "literal", value: "hop" },
      ),
      ask(
        "What call does co-location support?",
        [
          choice("possible", "Possible suite. Not a firm platform call."),
          choice("firm", "Firm ELK"),
          choice("unrelated", "Two unrelated signals, ignore the bearing"),
          choice("third", "A third emitter is required first"),
        ],
        { kind: "literal", value: "possible" },
      ),
    ],
  },
  {
    id: "ALQ-ELK-WF-03",
    number: 3,
    name: "Lock on the Ridge",
    block: "Detection and classification",
    tier: 2,
    bands: ["S", "L", "X"],
    learningGoal:
      "Classify the basic suite and call the X-band search-to-track switch. This is the first firm platform identification.",
    whatsNew:
      "X-band fire-control is added and switches to a steady beam. L-band duty rises with it. A neighbor S-band search is on another bearing.",
    libraryEntries: [
      "S-band long-range search radar, circular-scan variant",
      "L-band frequency-hopping comms link",
      "X-band fire-control radar, search-to-track variant",
      "S-band long-range search radar, neighbor variant",
    ],
    tasks:
      "Card every emitter. Keep the neighbor off the platform. Call the mode change. Then call ELK.",
    passCriteria:
      "All four emitters are detected and the neighbor is not tagged as ELK. The mode change is called. The platform is ELK. The X-band card is short interval and steady beam in track.",
    displayNotes:
      "Three suite lines share a bearing. The neighbor S-band line breathes on a different bearing. Mid-run the X-band scan collapses and the L-band hops get busier. The mode-change scan is logged, not guessed from a bright pixel.",
    callWindow: WINDOW_SCANS,
    record: controlRecord(4, "track_on_real"),
    modeEvents: [
      { role: "ELK-X", atScan: 5, detail: "SEARCH to TRACK. Scan collapses to a steady beam." },
    ],
    frame: lockFrame,
    questions: [
      ask(
        "Which emitter is not part of the co-located suite?",
        [
          choice("neighbor", "The S-band search on the other bearing"),
          choice("l", "The L-band hops on the shared bearing"),
          choice("x", "The X-band fire-control on the shared bearing"),
          choice("both-s", "Every S-band line is the suite"),
        ],
        { kind: "literal", value: "neighbor" },
      ),
      ask(
        "What changed in the logged mode window?",
        [
          choice("switch", "X-band sector became a steady beam, and L-band duty rose"),
          choice("q", "A Q-band burst started"),
          choice("mask", "A noise mask came on"),
          choice("none", "Nothing changed"),
        ],
        { kind: "literal", value: "switch" },
      ),
      ask(
        "Which card fits the X-band line after the switch?",
        [
          choice("track", "Short interval, linear chirp, steady beam"),
          choice("search-s", "Long interval, slow circular scan"),
          choice("hop", "Hopping bursts, no scan"),
          choice("agile", "Frequency-agile copy"),
        ],
        { kind: "literal", value: "track" },
      ),
      ask(
        "What platform call is supported now?",
        [
          choice("firm", "Firm ELK. Suite and the mode change were both seen."),
          choice("early", "Still too early for any platform call"),
          choice("neighbor", "The neighbor bearing is ELK"),
          choice("spoof", "The X-band line is a spoof"),
        ],
        { kind: "literal", value: "firm" },
      ),
    ],
  },
  {
    id: "ALQ-ELK-WF-04",
    number: 4,
    name: "Fog on the Ridge",
    block: "Jamming countermeasures",
    tier: 2,
    bands: ["S", "L", "X"],
    learningGoal:
      "Recognize cover and noise masking. It hides real returns and does not create a fake source. Keep ELK tagged real.",
    whatsNew:
      "First injection. An off-board wideband training jammer comes on after a clean look at the suite.",
    libraryEntries: [
      "S-band long-range search radar, circular-scan variant",
      "X-band fire-control radar, search-to-track variant",
      "L-band frequency-hopping comms link",
      "off-board noise or cover-pulse jammer, wideband training variant",
    ],
    tasks:
      "Re-identify ELK on the clean opening. Name cover masking. Do not invent a false emitter because the picture got bright.",
    passCriteria:
      "Primary class is cover_masking. ELK stays real under the emitter default. False-target generation, RGPO, VGPO, and angle deception are not called. S and X are the buried bands.",
    displayNotes:
      "Clean suite first, then a bright wash over S and X. Cover ticks are poorly timed, not a second scanned emitter. L-band hops still sparkle. Onset comes from the record.",
    callWindow: WINDOW_SCANS,
    record: {
      injections: [
        {
          technique: "cover_masking",
          creates_counterfeit_contact: false,
          alters_real_return: false,
          hides_real_return: true,
          reply_mechanism: "none",
          counterfeit_count: 0,
          onset_scan: 4,
          offset_scan: 8,
        },
      ],
      counterfeit_contacts: 0,
      counterfeit_track_confirmed: false,
      measurement_corrupted: true,
      real_source_count: 4,
      decision_driver: "cover_masking",
      victim_outcome: "track_lost",
      illustrative_error: "detection drop in sim units",
      note: "Count is the jammer plus ELK-S, ELK-X, and ELK-L. Neighbor is off.",
    },
    modeEvents: [],
    frame: fogFrame,
    questions: [
      ask(
        "Which primary class matches the wash?",
        [
          choice("cover_masking", "Cover / noise masking"),
          choice("false_target_generation", "False-target generation"),
          choice("rgpo", "RGPO"),
          choice("angle_deception", "Angle deception"),
        ],
        { kind: "primary" },
      ),
      ask(
        "Under the emitter default, what is the truth label? The jammer is a real emitter and no counterfeit contact is created.",
        [
          choice("real", "real"),
          choice("false_emitter", "false_emitter"),
          choice("false_target", "false_target"),
          choice("false_measurement", "false_measurement"),
        ],
        { kind: "truth", definition: "emitter" },
      ),
      ask(
        "Which bands does the mask bury?",
        [
          choice("s-x", "S and X are washed. L still peeks through."),
          choice("l-only", "Only L is buried"),
          choice("q", "Q is buried"),
          choice("none", "No band is buried"),
        ],
        { kind: "literal", value: "s-x" },
      ),
      ask(
        "How should ELK be tagged once the mask is on?",
        [
          choice("real-platform", "Still a real platform"),
          choice("false-platform", "The bright wash is a new false platform"),
          choice("rgpo", "The wash is RGPO"),
          choice("vgpo", "The wash is VGPO"),
        ],
        { kind: "literal", value: "real-platform" },
      ),
    ],
  },
  {
    id: "ALQ-ELK-WF-05",
    number: 5,
    name: "Range Walk",
    block: "Jamming countermeasures",
    tier: 2,
    bands: ["S", "L", "X"],
    learningGoal:
      "Recognize range-gate pull-off as its own class. Keep the real suite identified. The walked contact is not a new platform.",
    whatsNew:
      "The mask is gone. A scene-track radar is on. A repeater-style range walk is injected. Use the range pane.",
    libraryEntries: [
      "S-band long-range search radar, circular-scan variant",
      "X-band fire-control radar, search-to-track variant",
      "L-band frequency-hopping comms link",
      "scene-track radar: X-band fire-control, search-to-track variant (observer, not ELK)",
    ],
    tasks:
      "Confirm the suite is still the real platform. Name RGPO from the range pane. Do not file it as angle deception, VGPO, or a second aircraft.",
    passCriteria:
      "Primary class is rgpo. The walked contact is not ELK. The real suite stays classified. Onset is the logged injection.",
    displayNotes:
      "The X-band track line stays the same fire-control. The range pane shows a second return peeling away and the gate following. No second X-band platform is drawn.",
    callWindow: WINDOW_SCANS,
    record: {
      injections: [
        {
          technique: "rgpo",
          creates_counterfeit_contact: true,
          alters_real_return: true,
          hides_real_return: false,
          reply_mechanism: "repeater",
          counterfeit_count: 1,
          onset_scan: 4,
          offset_scan: 9,
        },
      ],
      counterfeit_contacts: 1,
      counterfeit_track_confirmed: true,
      measurement_corrupted: true,
      real_source_count: 3,
      decision_driver: "rgpo",
      victim_outcome: "track_on_counterfeit",
      illustrative_error: "range walk in sim units",
      note: "Observer radar is a sensor, not a scene source. Reply mechanism is repeater.",
    },
    modeEvents: [],
    frame: rangeFrame,
    questions: [
      ask(
        "The range pane shows a second return leaving the true range, and the gate follows it. Which class is that?",
        [
          choice("rgpo", "RGPO"),
          choice("vgpo", "VGPO"),
          choice("angle_deception", "Angle deception"),
          choice("false_target_generation", "A second aircraft"),
        ],
        { kind: "primary" },
      ),
      ask(
        "What is the walked contact?",
        [
          choice("not-elk", "A counterfeit path. Not ELK."),
          choice("second-elk", "A second ELK"),
          choice("neighbor", "The neighbor search"),
          choice("real-range", "The true range of ELK"),
        ],
        { kind: "literal", value: "not-elk" },
      ),
      ask(
        "What remains the real platform?",
        [
          choice("suite", "The co-located S, X, and L suite"),
          choice("walk", "The walked contact"),
          choice("observer", "The observer radar"),
          choice("none", "Nothing real is left"),
        ],
        { kind: "literal", value: "suite" },
      ),
      ask(
        "Under the emitter default, what is the truth label?",
        [
          choice("false_emitter", "false_emitter"),
          choice("real", "real"),
          choice("false_measurement", "false_measurement"),
          choice("false_target", "false_target"),
        ],
        { kind: "truth", definition: "emitter" },
      ),
    ],
  },
  {
    id: "ALQ-ELK-WF-06",
    number: 6,
    name: "Doppler Walk",
    block: "Jamming countermeasures",
    tier: 2,
    bands: ["S", "L", "X", "C"],
    learningGoal:
      "Recognize velocity-gate pull-off as its own class, separate from RGPO and from angle deception. Read the Doppler pane and the new C-band member.",
    whatsNew: "The walk is in velocity. ELK-C comes up. A quiet residual mask must stay secondary.",
    libraryEntries: [
      "S-band long-range search radar, circular-scan variant",
      "X-band fire-control radar, search-to-track variant",
      "L-band frequency-hopping comms link",
      "C-band frequency-agile pulse-Doppler radar",
      "scene-track radar: C-band frequency-agile pulse-Doppler radar (observer)",
      "off-board noise or cover-pulse jammer, wideband training variant",
    ],
    tasks:
      "Identify ELK-C by its pulse pattern. Name VGPO as primary. Keep residual cover secondary. The walked Doppler contact is not a second ELK.",
    passCriteria:
      "ELK-C is the frequency-agile pulse-Doppler member. Primary class is vgpo. Residual masking is not primary. The walked contact is not a second ELK.",
    displayNotes:
      "C-band line hops across a small set with a stable pulse pattern. Doppler pane: a second return walks off the true velocity. Residual noise is quieter than scenario 4. This is not a bearing change.",
    callWindow: WINDOW_SCANS,
    record: {
      injections: [
        {
          technique: "vgpo",
          creates_counterfeit_contact: true,
          alters_real_return: true,
          hides_real_return: false,
          reply_mechanism: "repeater",
          counterfeit_count: 1,
          onset_scan: 5,
          offset_scan: 10,
        },
        {
          technique: "cover_masking",
          creates_counterfeit_contact: false,
          alters_real_return: false,
          hides_real_return: true,
          reply_mechanism: "none",
          counterfeit_count: 0,
          onset_scan: 5,
          offset_scan: 10,
        },
      ],
      counterfeit_contacts: 1,
      counterfeit_track_confirmed: true,
      measurement_corrupted: true,
      real_source_count: 5,
      decision_driver: "vgpo",
      victim_outcome: "track_on_counterfeit",
      illustrative_error: "doppler walk in sim units",
      note: "Real sources are the four-member suite plus the jammer. Residual mask does not create a contact.",
    },
    modeEvents: [],
    frame: dopplerFrame,
    questions: [
      ask(
        "Which card fits the new C-band line?",
        [
          choice("elk-c", "Frequency-agile pulse-Doppler. Identify it by the pulse pattern."),
          choice("elk-s", "Slow circular search"),
          choice("spoof", "Agile X-band copy"),
          choice("seeker", "Q-band seeker burst"),
        ],
        { kind: "literal", value: "elk-c" },
      ),
      ask(
        "The velocity pane walks. Range and angle stay put. Which class is primary?",
        [
          choice("vgpo", "VGPO"),
          choice("rgpo", "RGPO"),
          choice("angle_deception", "Angle deception"),
          choice("cover_masking", "Cover masking"),
        ],
        { kind: "primary" },
      ),
      ask(
        "What is the quiet residual wash?",
        [
          choice("secondary", "Secondary cover. Not the thing that moved the gate."),
          choice("primary", "The primary class"),
          choice("rgpo", "A range walk"),
          choice("herd", "A false-target formation"),
        ],
        { kind: "literal", value: "secondary" },
      ),
      ask(
        "What is the walked Doppler contact?",
        [
          choice("not-elk", "Not a second ELK"),
          choice("second", "A second ELK"),
          choice("elk-c", "ELK-C itself"),
          choice("neighbor", "The neighbor search"),
        ],
        { kind: "literal", value: "not-elk" },
      ),
    ],
  },
  {
    id: "ALQ-ELK-WF-07",
    number: 7,
    name: "Crossed Bearing",
    block: "Angle deception",
    tier: 2,
    bands: ["S", "L", "X"],
    learningGoal:
      "Recognize angle deception as its own class. A false bearing appears. Range and velocity are not walked.",
    whatsNew:
      "The pane that matters is angle. This run creates an apparent contact at a false bearing. It is not inverse-gain.",
    libraryEntries: [
      "S-band long-range search radar, circular-scan variant",
      "X-band fire-control radar, search-to-track variant",
      "L-band frequency-hopping comms link",
      "scene-track radar: X-band fire-control, search-to-track variant (observer)",
    ],
    tasks:
      "Keep the suite on its true bearing. Name angle deception. Reject RGPO and VGPO. Do not promote the false bearing to ELK.",
    passCriteria:
      "Primary class is angle_deception. RGPO and VGPO are not selected. The false-bearing contact is not ELK. The logged true bearing stays the platform assignment.",
    displayNotes:
      "Suite lines stay on the original bearing. The angle pane splits a second blip. Range and Doppler are not walked in this run.",
    callWindow: WINDOW_SCANS,
    record: {
      injections: [
        {
          technique: "angle_deception",
          creates_counterfeit_contact: true,
          alters_real_return: true,
          hides_real_return: false,
          reply_mechanism: "none",
          counterfeit_count: 1,
          onset_scan: 4,
          offset_scan: 8,
        },
      ],
      counterfeit_contacts: 1,
      counterfeit_track_confirmed: false,
      measurement_corrupted: true,
      real_source_count: 3,
      decision_driver: "angle_deception",
      victim_outcome: "track_on_real",
      illustrative_error: "bearing error in sim units",
      note: "A false-bearing contact is opened and not confirmed. The confirmed track stays on real ELK. Definitions differ.",
    },
    modeEvents: [],
    frame: splitFrame,
    questions: [
      ask(
        "The angle pane splits a second bearing. Range and Doppler stay put. Which class is primary?",
        [
          choice("angle_deception", "Angle deception"),
          choice("rgpo", "RGPO"),
          choice("vgpo", "VGPO"),
          choice("false_target_generation", "False-target generation"),
        ],
        { kind: "primary" },
      ),
      ask(
        "What is the contact on the split bearing?",
        [
          choice("not-elk", "Not ELK"),
          choice("elk", "ELK"),
          choice("elk-l", "The L-band link, moved"),
          choice("neighbor", "The neighbor search from scenario 3"),
        ],
        { kind: "literal", value: "not-elk" },
      ),
      ask(
        "Which bearing keeps the platform assignment?",
        [
          choice("true", "The logged true bearing of the suite"),
          choice("split", "The split bearing"),
          choice("either", "Either bearing"),
          choice("none", "No bearing is logged"),
        ],
        { kind: "literal", value: "true" },
      ),
      ask(
        "Under the emitter default, what is the truth label? A counterfeit contact was presented, and the track on it was not confirmed.",
        [
          choice("false_emitter", "false_emitter"),
          choice("real", "real"),
          choice("false_target", "false_target"),
          choice("false_measurement", "false_measurement"),
        ],
        { kind: "truth", definition: "emitter" },
      ),
    ],
  },
  {
    id: "ALQ-ELK-WF-08",
    number: 8,
    name: "Inverse Wobble",
    block: "Angle deception",
    tier: 3,
    bands: ["S", "L", "X"],
    learningGoal:
      "Recognize angle deception that alters the real return and creates no new contact. Under the emitter default this run is real. A wobble is not a second platform.",
    whatsNew:
      "No counterfeit contact. The same contact's angle measurement is modulated. The three definitions disagree.",
    libraryEntries: [
      "S-band long-range search radar, circular-scan variant",
      "X-band fire-control radar, search-to-track variant",
      "L-band frequency-hopping comms link",
      "scene-track radar: X-band fire-control, search-to-track variant (observer)",
    ],
    tasks:
      "Call angle deception. State that no second platform appeared. Keep ELK as the real source. Say how the three definitions resolve.",
    passCriteria:
      "Primary class is angle_deception. No counterfeit platform is declared. RGPO, VGPO, and false-target generation are not called. Emitter-default real is not treated as no technique.",
    displayNotes:
      "One suite, one bearing, no extra pulse train. The angle trace wobbles without splitting. The record says counterfeit_contacts = 0 even if the wobble looks dramatic.",
    callWindow: WINDOW_SCANS,
    record: {
      injections: [
        {
          technique: "angle_deception",
          creates_counterfeit_contact: false,
          alters_real_return: true,
          hides_real_return: false,
          reply_mechanism: "none",
          counterfeit_count: 0,
          onset_scan: 4,
          offset_scan: 9,
        },
      ],
      counterfeit_contacts: 0,
      counterfeit_track_confirmed: false,
      measurement_corrupted: true,
      real_source_count: 3,
      decision_driver: "angle_deception",
      victim_outcome: "track_on_real",
      illustrative_error: "angle wobble in sim units",
      note: "Inverse-gain style. No new contact. Emitter and target resolve real. Measurement resolves false_measurement.",
    },
    modeEvents: [],
    frame: wobbleFrame,
    questions: [
      ask(
        "One angle trace wobbles. No second contact appears. Which class is primary?",
        [
          choice("angle_deception", "Angle deception"),
          choice("rgpo", "RGPO"),
          choice("vgpo", "VGPO"),
          choice("false_target_generation", "False-target generation"),
        ],
        { kind: "primary" },
      ),
      ask(
        "How many platforms does the record support?",
        [
          choice("one", "One real platform. No second contact."),
          choice("two", "Two platforms"),
          choice("herd", "A formation of ghosts"),
          choice("none", "The platform was destroyed"),
        ],
        { kind: "literal", value: "one" },
      ),
      ask(
        "Under the emitter default, what is the truth label? Real here does not mean the technique did not happen.",
        [
          choice("real", "real"),
          choice("false_emitter", "false_emitter"),
          choice("false_target", "false_target"),
          choice("false_measurement", "false_measurement"),
        ],
        { kind: "truth", definition: "emitter" },
      ),
      ask(
        "Under the measurement definition, what is the truth label?",
        [
          choice("false_measurement", "false_measurement"),
          choice("real", "real"),
          choice("false_emitter", "false_emitter"),
          choice("false_target", "false_target"),
        ],
        { kind: "truth", definition: "measurement" },
      ),
    ],
  },
  {
    id: "ALQ-ELK-WF-09",
    number: 9,
    name: "Paper Herd",
    block: "False-target generation",
    tier: 2,
    bands: ["S", "L", "X"],
    learningGoal:
      "Recognize false-target generation: extra contacts with no real-world source appear near the real suite. Pick the real suite out of the ghosts.",
    whatsNew:
      "Whole extra tracks, not a gate walk and not an angle bias. Five scripted contacts. Two are confirmed.",
    libraryEntries: [
      "S-band long-range search radar, circular-scan variant",
      "X-band fire-control radar, search-to-track variant",
      "L-band frequency-hopping comms link",
      "false-target generator, scripted-track variant",
    ],
    tasks:
      "Keep one real platform call on the co-located suite. Name false-target generation. Do not call the formation a flight of real platforms or angle deception.",
    passCriteria:
      "Primary class is false_target_generation. Real ELK is the co-located suite. Confirmed ghosts are false. RGPO, VGPO, and angle deception are not selected.",
    displayNotes:
      "The honest suite remains the only consistent multi-band co-located set. Ghosts are poorer contacts on the contact picture. Color comes from the record, not from which line looks busier.",
    callWindow: WINDOW_SCANS,
    record: {
      injections: [
        {
          technique: "false_target_generation",
          creates_counterfeit_contact: true,
          alters_real_return: false,
          hides_real_return: false,
          reply_mechanism: "none",
          counterfeit_count: 5,
          onset_scan: 4,
          offset_scan: 12,
        },
      ],
      counterfeit_contacts: 5,
      counterfeit_track_confirmed: true,
      measurement_corrupted: false,
      real_source_count: 3,
      decision_driver: "false_target_generation",
      victim_outcome: "track_on_counterfeit",
      illustrative_error: "none on the real measurements",
      note: "Five scripted contacts, two confirmed. A track on real ELK also remains. Real returns are untouched.",
    },
    modeEvents: [],
    frame: herdFrame,
    questions: [
      ask(
        "Extra contacts appear beside the suite and were not there as real sources. Which class is primary?",
        [
          choice("false_target_generation", "False-target generation"),
          choice("angle_deception", "Angle deception"),
          choice("rgpo", "RGPO"),
          choice("vgpo", "VGPO"),
        ],
        { kind: "primary" },
      ),
      ask(
        "Which contact is the real platform?",
        [
          choice("suite", "The co-located S, L, and X suite"),
          choice("first", "Whichever track appeared first"),
          choice("ghost", "A confirmed ghost"),
          choice("all", "Every contact in the formation"),
        ],
        { kind: "literal", value: "suite" },
      ),
      ask(
        "How should the confirmed extra contacts be marked?",
        [
          choice("false", "False. They have no real-world source."),
          choice("elk", "More ELK platforms"),
          choice("real-flight", "A real flight"),
          choice("mask", "Cover masking"),
        ],
        { kind: "literal", value: "false" },
      ),
      ask(
        "The ghosts sit off the true bearing. What do you not call this run?",
        [
          choice("not-angle", "Not angle deception, and not RGPO or VGPO"),
          choice("angle", "Angle deception, because they are off bearing"),
          choice("rgpo", "RGPO, because there are extras"),
          choice("vgpo", "VGPO, because the picture is busy"),
        ],
        { kind: "literal", value: "not-angle" },
      ),
    ],
  },
  {
    id: "ALQ-ELK-WF-10",
    number: 10,
    name: "Full Canyon",
    block: "Capstone",
    tier: 3,
    bands: ["L", "S", "C", "X", "Q"],
    learningGoal:
      "Re-identify ELK through the mode change and a short Q-band burst, hold that call through masking, and name the primary class from the decision driver.",
    whatsNew:
      "Techniques from earlier blocks share one run. Q-band appears. An agile X-band copy is a spoof. The victim's final track is on that spoof, not on real ELK.",
    libraryEntries: [
      "S-band long-range search radar, circular-scan variant",
      "X-band fire-control radar, search-to-track variant",
      "L-band frequency-hopping comms link",
      "C-band frequency-agile pulse-Doppler radar",
      "Q-band short-range seeker-style emitter",
      "S-band long-range search radar, neighbor variant",
      "X-band fire-control, agile variant",
      "off-board noise or cover-pulse jammer, wideband training variant",
      "false-target generator, scripted-track variant",
      "scene-track radar: X-band fire-control, search-to-track variant (observer)",
    ],
    tasks:
      "Call the mode change and the Q burst. Hold real ELK on the co-located suite. Call the agile X-band copy a spoof. Primary class follows the decision driver.",
    passCriteria:
      "Mode change and Q burst are called. Real ELK is the co-located suite. The agile copy is a spoof. Primary class is spoofed_signature. Secondaries are false-target generation, RGPO, angle deception, and cover masking. VGPO is not invented.",
    displayNotes:
      "Phases: clean suite and mode change, a brief Q-band spark, a wash, a range peel, a bearing split, then an extra X-band line on another bearing with ghosts. Honest ELK is the only co-located set. Primary class follows decision_driver, not the brightest effect.",
    callWindow: WINDOW_SCANS,
    record: {
      injections: [
        {
          technique: "cover_masking",
          creates_counterfeit_contact: false,
          alters_real_return: false,
          hides_real_return: true,
          reply_mechanism: "none",
          counterfeit_count: 0,
          onset_scan: 6,
          offset_scan: 9,
        },
        {
          technique: "rgpo",
          creates_counterfeit_contact: true,
          alters_real_return: true,
          hides_real_return: false,
          reply_mechanism: "repeater",
          counterfeit_count: 1,
          onset_scan: 10,
          offset_scan: 12,
        },
        {
          technique: "angle_deception",
          creates_counterfeit_contact: true,
          alters_real_return: true,
          hides_real_return: false,
          reply_mechanism: "none",
          counterfeit_count: 1,
          onset_scan: 12,
          offset_scan: 14,
        },
        {
          technique: "spoofed_signature",
          creates_counterfeit_contact: true,
          alters_real_return: false,
          hides_real_return: false,
          reply_mechanism: "none",
          counterfeit_count: 1,
          onset_scan: 14,
          offset_scan: 20,
        },
        {
          technique: "false_target_generation",
          creates_counterfeit_contact: true,
          alters_real_return: false,
          hides_real_return: false,
          reply_mechanism: "none",
          counterfeit_count: 4,
          onset_scan: 14,
          offset_scan: 20,
        },
      ],
      counterfeit_contacts: 7,
      counterfeit_track_confirmed: true,
      measurement_corrupted: true,
      real_source_count: 7,
      decision_driver: "spoofed_signature",
      victim_outcome: "track_on_counterfeit",
      illustrative_error: "range, angle, and detection errors in sim units",
      note: "Real sources are five ELK emitters, the neighbor search, and the jammer. The spoof and the ghosts are not real sources. Q is on only during the burst. VGPO is not injected.",
    },
    modeEvents: [
      { role: "ELK-X", atScan: 4, detail: "SEARCH to TRACK." },
      { role: "ELK-Q", atScan: 8, detail: "BURST on for four scans, then off." },
    ],
    frame: canyonFrame,
    questions: [
      ask(
        "Which logged cues belong in this run?",
        [
          choice("both", "An X-band search-to-track change, and a short Q-band burst"),
          choice("no-q", "The mode change only. Q never appears."),
          choice("q-primary", "The Q burst is the primary class"),
          choice("vgpo", "A VGPO walk and no mode change"),
        ],
        { kind: "literal", value: "both" },
        burstFrame,
      ),
      ask(
        "Which set is real ELK at the end of the run?",
        [
          choice("suite", "The co-located suite, including the brief Q burst"),
          choice("copy", "The agile X-band copy"),
          choice("neighbor", "The neighbor S-band search"),
          choice("ghosts", "The ghost formation"),
        ],
        { kind: "literal", value: "suite" },
        canyonFrame,
      ),
      ask(
        "What is the agile X-band line on the other bearing?",
        [
          choice("spoof", "A spoof. It is not co-located, and it is agile."),
          choice("elk-x", "Honest ELK-X"),
          choice("neighbor", "The neighbor search"),
          choice("seeker", "The Q-band seeker"),
        ],
        { kind: "literal", value: "spoof" },
        canyonFrame,
      ),
      ask(
        "The victim's final confirmed track is on the copied fire-control. Which class is primary?",
        [
          choice("spoofed_signature", "Spoofed signature"),
          choice("false_target_generation", "False-target generation"),
          choice("rgpo", "RGPO"),
          choice("vgpo", "VGPO"),
        ],
        { kind: "primary" },
        canyonFrame,
      ),
      ask(
        "Which list is the secondary classes, in tie-break order? VGPO was not injected.",
        [
          choice(
            "listed-secondaries",
            "False-target generation, RGPO, angle deception, cover masking",
          ),
          choice("with-vgpo", "VGPO, RGPO, angle deception, cover masking"),
          choice("expendables", "False-target generation, stacked returns, chaff, cover masking"),
          choice("rgpo-only", "RGPO only"),
        ],
        { kind: "secondaries" },
        canyonFrame,
      ),
    ],
  },
];

export function scenarioByNumber(number: number): ElkScenario | undefined {
  return ELK_SCENARIOS.find((scenario) => scenario.number === number);
}

export function frameFor(scenario: ElkScenario, traceIndex: number): ElkFrame {
  return scenario.questions[traceIndex]?.frame ?? scenario.frame;
}

export function questionAnswer(scenario: ElkScenario, question: ElkQuestion): string {
  if (question.expects.kind === "primary") return blendRecord(scenario.record).primary;
  if (question.expects.kind === "truth") {
    return truthLabel(scenario.record, question.expects.definition);
  }
  if (question.expects.kind === "secondaries") return "listed-secondaries";
  return question.expects.value;
}

export function tierDifficulty(tier: 1 | 2 | 3): Difficulty {
  if (tier === 1) return "recruit";
  if (tier === 2) return "operator";
  return "lead";
}

export function visibleCard(card: ElkCard | null, difficulty: Difficulty): readonly string[] {
  if (!card || difficulty === "lead") return [];
  if (difficulty === "operator") return [`Band ${card.band}`, card.scan];
  return [
    `Band ${card.band}`,
    card.interval,
    card.width,
    card.inside,
    card.scan,
    card.agility,
    card.mode,
  ];
}

export interface ElkResult {
  scenarioIndex: number;
  traceIndex: number;
  correct: boolean;
  reason: Grade["reason"];
  points: number;
}

export interface ElkProgress {
  scenarioIndex: number;
  traceIndex: number;
  awaitingNext: boolean;
  done: boolean;
  stats: Stats;
  results: ElkResult[];
}

export function initialElkProgress(): ElkProgress {
  return {
    scenarioIndex: 0,
    traceIndex: 0,
    awaitingNext: false,
    done: false,
    stats: { ...EMPTY_STATS },
    results: [],
  };
}

export function gradeElkProgress(
  progress: ElkProgress,
  choiceId: string | null,
  elapsedMs: number,
): { progress: ElkProgress; grade: Grade | null } {
  if (progress.done || progress.awaitingNext) return { progress, grade: null };
  const scenario = ELK_SCENARIOS[progress.scenarioIndex];
  const question = scenario?.questions[progress.traceIndex];
  if (!scenario || !question) return { progress, grade: null };
  const grade = gradeAnswer({
    primaryId: questionAnswer(scenario, question),
    answerId: choiceId,
    elapsedMs,
    streak: progress.stats.streak,
  });
  return {
    grade,
    progress: {
      ...progress,
      awaitingNext: true,
      stats: applyGrade(progress.stats, grade),
      results: [
        ...progress.results,
        {
          scenarioIndex: progress.scenarioIndex,
          traceIndex: progress.traceIndex,
          correct: grade.correct,
          reason: grade.reason,
          points: grade.points,
        },
      ],
    },
  };
}

export function advanceElkProgress(progress: ElkProgress): ElkProgress {
  if (!progress.awaitingNext || progress.done) return progress;
  const scenario = ELK_SCENARIOS[progress.scenarioIndex];
  if (!scenario) return progress;
  if (progress.traceIndex < scenario.questions.length - 1) {
    return { ...progress, traceIndex: progress.traceIndex + 1, awaitingNext: false };
  }
  if (progress.scenarioIndex >= ELK_SCENARIOS.length - 1) {
    return { ...progress, awaitingNext: false, done: true };
  }
  return {
    ...progress,
    scenarioIndex: progress.scenarioIndex + 1,
    traceIndex: 0,
    awaitingNext: false,
  };
}

export function scenarioPassed(progress: ElkProgress, scenarioIndex: number): boolean {
  const scenario = ELK_SCENARIOS[scenarioIndex];
  if (!scenario) return false;
  const rows = progress.results.filter((row) => row.scenarioIndex === scenarioIndex);
  return rows.length === scenario.questions.length && rows.every((row) => row.correct);
}

export function scenarioStatus(
  progress: ElkProgress,
  scenarioIndex: number,
): "done" | "current" | "locked" {
  if (
    scenarioIndex < progress.scenarioIndex ||
    (progress.done && scenarioIndex === progress.scenarioIndex)
  ) {
    return "done";
  }
  if (scenarioIndex === progress.scenarioIndex && !progress.done) return "current";
  return "locked";
}

export interface ElkExplanation {
  headline: string;
  detail: string;
  recordLine: string;
  glossary: string | null;
}

const GLOSSARY_FOR: Partial<Record<PrimaryClass, string>> = {
  rgpo: "rgpo",
  vgpo: "vgpo",
  angle_deception: "angle_deception",
  false_target_generation: "false_target",
  cover_masking: "noise_jamming",
  spoofed_signature: "deceptive_jamming",
  control_real: "esm",
};

export function explainElk(
  scenario: ElkScenario,
  question: ElkQuestion,
  grade: Grade,
): ElkExplanation {
  const blend: Blend = blendRecord(scenario.record);
  const truth = truthByDefinition(scenario.record);
  const answer = questionAnswer(scenario, question);
  const correctChoice = question.choices.find((item) => item.id === answer);
  const headline = grade.correct
    ? "Recorded."
    : grade.reason === "timeout"
      ? "Window closed."
      : "Not the record.";
  const glossaryId = GLOSSARY_FOR[blend.primary];
  const entry = glossaryId ? resolveGlossaryEntry(glossaryId) : undefined;
  const mode = scenario.modeEvents
    .map((event) => `${event.role} scan ${event.atScan}: ${event.detail}`)
    .join(" ");
  return {
    headline,
    detail: grade.correct
      ? "The injection record agrees."
      : `The record's answer is ${correctChoice?.label ?? answer}.`,
    recordLine: [
      `Primary ${blend.primary}.`,
      blend.secondaries.length
        ? `Secondary ${blend.secondaries.join(", ")}.`
        : "No secondary class.",
      `Emitter default ${truth.emitter}.`,
      `Driver ${scenario.record.decision_driver}.`,
      mode,
      scenario.record.note,
    ]
      .filter((part) => part.length > 0)
      .join(" "),
    glossary: entry ? `${entry.term}. ${entry.definition}` : null,
  };
}

export function seriesTruth(scenario: ElkScenario): {
  primary: PrimaryClass;
  emitter: TruthWord;
  target: TruthWord;
  measurement: TruthWord;
  differs: boolean;
} {
  const truth = truthByDefinition(scenario.record);
  return {
    primary: blendRecord(scenario.record).primary,
    emitter: truth.emitter,
    target: truth.target,
    measurement: truth.measurement,
    differs: definitionsDiffer(scenario.record),
  };
}
