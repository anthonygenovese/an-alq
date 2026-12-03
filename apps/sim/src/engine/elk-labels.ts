// SPDX-License-Identifier: MIT
/**
 * Label schema, blend rule, and injection-record ground truth for the ELK
 * series. Truth labels are resolved from the record. They are never stored
 * as a hand-set field. Synthetic training data only. Nothing here transmits.
 */

export const FALSE_DEFINITIONS = ["emitter", "target", "measurement"] as const;
export type FalseDefinition = (typeof FALSE_DEFINITIONS)[number];

export const V1_FALSE_DEFINITION: FalseDefinition = "emitter";

export const PRIMARY_CLASSES = [
  "control_real",
  "false_target_generation",
  "angle_deception",
  "stacked_returns",
  "rgpo",
  "vgpo",
  "cover_masking",
  "repeater_transponder_ft",
  "chaff_decoy",
  "spoofed_signature",
] as const;
export type PrimaryClass = (typeof PRIMARY_CLASSES)[number];

export type Technique = Exclude<PrimaryClass, "control_real">;

/** Tie-break order for secondaries, and for equal dominance. */
export const TIE_BREAK = [
  "spoofed_signature",
  "repeater_transponder_ft",
  "false_target_generation",
  "stacked_returns",
  "chaff_decoy",
  "rgpo",
  "vgpo",
  "angle_deception",
  "cover_masking",
] as const satisfies readonly Technique[];

export const REPLY_MECHANISMS = ["repeater", "transponder", "both", "none"] as const;
export type ReplyMechanism = (typeof REPLY_MECHANISMS)[number];

export const VICTIM_OUTCOMES = [
  "track_on_real",
  "track_on_counterfeit",
  "track_lost",
  "no_track",
] as const;
export type VictimOutcome = (typeof VICTIM_OUTCOMES)[number];

export type TruthWord = "real" | "false_emitter" | "false_target" | "false_measurement";

export interface Injection {
  technique: Technique;
  creates_counterfeit_contact: boolean;
  alters_real_return: boolean;
  hides_real_return: boolean;
  reply_mechanism: ReplyMechanism;
  counterfeit_count: number;
  onset_scan: number;
  offset_scan: number;
}

export interface InjectionRecord {
  injections: readonly Injection[];
  counterfeit_contacts: number;
  counterfeit_track_confirmed: boolean;
  measurement_corrupted: boolean;
  real_source_count: number;
  decision_driver: Technique | "none";
  victim_outcome: VictimOutcome;
  /** Qualitative sim-unit note. Not a procedure and not a real measurement. */
  illustrative_error: string;
  /** Extra record note when one outcome field cannot say two true things. */
  note: string;
}

export interface TruthByDefinition {
  emitter: "real" | "false_emitter";
  target: "real" | "false_target";
  measurement: "real" | "false_measurement";
}

export interface Blend {
  primary: PrimaryClass;
  secondaries: Technique[];
}

/**
 * Emitter is false when a counterfeit contact was presented.
 * Target is false when the victim confirmed a track on a counterfeit.
 * Measurement is false when a real source's measurement was corrupted.
 */
export function truthByDefinition(record: InjectionRecord): TruthByDefinition {
  return {
    emitter: record.counterfeit_contacts > 0 ? "false_emitter" : "real",
    target: record.counterfeit_track_confirmed ? "false_target" : "real",
    measurement: record.measurement_corrupted ? "false_measurement" : "real",
  };
}

export function truthLabel(record: InjectionRecord, definition: FalseDefinition): TruthWord {
  return truthByDefinition(record)[definition];
}

export function isFalse(label: TruthWord): boolean {
  return label !== "real";
}

/** True when the three definitions do not agree on real versus false. */
export function definitionsDiffer(record: InjectionRecord): boolean {
  const truth = truthByDefinition(record);
  const flags = [isFalse(truth.emitter), isFalse(truth.target), isFalse(truth.measurement)];
  return new Set(flags).size > 1;
}

function tieRank(technique: Technique): number {
  const index = TIE_BREAK.indexOf(technique);
  return index === -1 ? TIE_BREAK.length : index;
}

/**
 * Primary class is the decision driver when several techniques create a
 * counterfeit source. If none create a source, the driver is the technique
 * that dominates. A record with no injections is a clean control.
 * Every other injection is a secondary, sorted by the tie-break order.
 */
export function blendRecord(record: InjectionRecord): Blend {
  if (record.injections.length === 0) {
    return { primary: "control_real", secondaries: [] };
  }
  const creators = record.injections.filter((item) => item.creates_counterfeit_contact);
  let primary: PrimaryClass;
  if (creators.length === 0) {
    primary = record.decision_driver === "none" ? "control_real" : record.decision_driver;
  } else if (
    record.decision_driver !== "none" &&
    creators.some((item) => item.technique === record.decision_driver)
  ) {
    primary = record.decision_driver;
  } else {
    const sorted = [...creators].sort((a, b) => tieRank(a.technique) - tieRank(b.technique));
    primary = sorted[0]?.technique ?? "control_real";
  }
  const secondaries = record.injections
    .map((item) => item.technique)
    .filter((technique) => technique !== primary);
  secondaries.sort((a, b) => tieRank(a) - tieRank(b));
  return { primary, secondaries };
}
