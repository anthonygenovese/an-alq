// SPDX-License-Identifier: MIT
import { describe, expect, it } from "vitest";
import { CATALOG_BANDS, emitterById, emitterLibrary } from "@an-alq/emitters";
import { blendRecord, truthByDefinition, truthLabel } from "../src/engine/elk-labels.js";
import { drawElkParameters, ELK_SUITE, laneEnergy, sampleElkRow } from "../src/engine/elk-paint.js";
import { gradeAnswer } from "../src/engine/scoring.js";
import {
  advanceElkProgress,
  ELK_OPEN_ITEMS,
  ELK_SCENARIOS,
  ELK_SERIES_BOUNDS,
  gradeElkProgress,
  initialElkProgress,
  questionAnswer,
  scenarioByNumber,
  scenarioPassed,
  scenarioStatus,
  seriesTruth,
  tierDifficulty,
  visibleCard,
  type ElkProgress,
} from "../src/engine/elk-series.js";

const TABLE = [
  ["control_real", "real", "real", "real", false],
  ["control_real", "real", "real", "real", false],
  ["control_real", "real", "real", "real", false],
  ["cover_masking", "real", "real", "false_measurement", true],
  ["rgpo", "false_emitter", "false_target", "false_measurement", false],
  ["vgpo", "false_emitter", "false_target", "false_measurement", false],
  ["angle_deception", "false_emitter", "real", "false_measurement", true],
  ["angle_deception", "real", "real", "false_measurement", true],
  ["false_target_generation", "false_emitter", "false_target", "real", true],
  ["spoofed_signature", "false_emitter", "false_target", "false_measurement", false],
] as const;

describe("ELK ground truth", () => {
  it("has ten scenarios in order and resolves the spec table from the injection record", () => {
    expect(ELK_SCENARIOS.map((scenario) => scenario.number)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
    ]);
    expect(ELK_SCENARIOS.map((scenario) => scenario.id)).toEqual([
      "ALQ-ELK-WF-01",
      "ALQ-ELK-WF-02",
      "ALQ-ELK-WF-03",
      "ALQ-ELK-WF-04",
      "ALQ-ELK-WF-05",
      "ALQ-ELK-WF-06",
      "ALQ-ELK-WF-07",
      "ALQ-ELK-WF-08",
      "ALQ-ELK-WF-09",
      "ALQ-ELK-WF-10",
    ]);
    ELK_SCENARIOS.forEach((scenario, index) => {
      const row = TABLE[index];
      const truth = seriesTruth(scenario);
      expect(truth.primary).toBe(row?.[0]);
      expect(truth.emitter).toBe(row?.[1]);
      expect(truth.target).toBe(row?.[2]);
      expect(truth.measurement).toBe(row?.[3]);
      expect(truth.differs).toBe(row?.[4]);
      expect(truthLabel(scenario.record, "emitter")).toBe(
        truthByDefinition(scenario.record).emitter,
      );
    });
    const falseRuns = ELK_SCENARIOS.filter(
      (scenario) => truthLabel(scenario.record, "emitter") !== "real",
    ).map((scenario) => scenario.number);
    expect(falseRuns).toEqual([5, 6, 7, 9, 10]);
  });

  it("keeps RGPO and VGPO as their own classes and blends the capstone by decision driver", () => {
    expect(scenarioByNumber(5)?.record.decision_driver).toBe("rgpo");
    expect(scenarioByNumber(6)?.record.decision_driver).toBe("vgpo");
    expect(blendRecord(scenarioByNumber(6)!.record).secondaries).toEqual(["cover_masking"]);
    const capstone = blendRecord(scenarioByNumber(10)!.record);
    expect(capstone.primary).toBe("spoofed_signature");
    expect(capstone.secondaries).toEqual([
      "false_target_generation",
      "rgpo",
      "angle_deception",
      "cover_masking",
    ]);
    expect(capstone.secondaries).not.toContain("vgpo");
    expect(scenarioByNumber(10)?.record.counterfeit_contacts).toBe(7);
    expect(scenarioByNumber(8)?.record.counterfeit_contacts).toBe(0);
    expect(scenarioByNumber(4)?.record.victim_outcome).toBe("track_lost");
    expect(scenarioByNumber(1)?.record.victim_outcome).toBe("no_track");
  });

  it("does not invent catalog ids or a Q-band frequency model", () => {
    expect(emitterLibrary.emitters.length).toBeGreaterThanOrEqual(25);
    expect(emitterLibrary.emitters.length).toBeLessThan(100);
    expect(CATALOG_BANDS).not.toContain("Q-band");
    for (const scenario of ELK_SCENARIOS) {
      for (const entry of scenario.libraryEntries) {
        expect(emitterById(entry)).toBeUndefined();
        expect(entry.length).toBeGreaterThan(8);
      }
    }
    expect(scenarioByNumber(10)?.bands).toEqual(["L", "S", "C", "X", "Q"]);
    expect(scenarioByNumber(1)?.bands).toEqual(["S"]);
    expect(ELK_SERIES_BOUNDS.transmits).toBe(false);
    expect(ELK_SERIES_BOUNDS.operational).toBe(false);
    expect(ELK_OPEN_ITEMS).toHaveLength(10);
  });

  it("draws suite parameters inside the illustrative sim-unit ranges", () => {
    for (let seed = 1; seed <= 24; seed += 1) {
      for (const drawn of drawElkParameters(seed)) {
        const profile = ELK_SUITE.find((entry) => entry.role === drawn.role);
        expect(profile).toBeDefined();
        expect(drawn.interval).toBeGreaterThanOrEqual(profile!.interval[0]);
        expect(drawn.interval).toBeLessThanOrEqual(profile!.interval[1]);
        expect(drawn.width).toBeGreaterThanOrEqual(profile!.width[0]);
        expect(drawn.width).toBeLessThanOrEqual(profile!.width[1]);
        expect(drawn.interval).toBeLessThan(100);
      }
    }
  });

  it("paints the scenario pictures in the sim-unit lanes", () => {
    const first = scenarioByNumber(1)!;
    const clean = sampleElkRow({ paints: first.frame.paints, row: 28, seed: 4 });
    expect(laneEnergy(clean, "S")).toBeGreaterThan(laneEnergy(clean, "Q"));
    expect(laneEnergy(clean, "L")).toBeLessThan(laneEnergy(clean, "S"));

    const fog = scenarioByNumber(4)!;
    const before = sampleElkRow({ paints: fog.frame.paints, row: 8, seed: 4 });
    const after = sampleElkRow({ paints: fog.frame.paints, row: 70, seed: 4 });
    expect(laneEnergy(after, "S")).toBeGreaterThan(laneEnergy(before, "S"));

    const burst = scenarioByNumber(10)?.questions[0]?.frame;
    expect(burst).toBeDefined();
    const during = sampleElkRow({ paints: burst!.paints, row: 40, seed: 4 });
    const later = sampleElkRow({ paints: burst!.paints, row: 80, seed: 4 });
    expect(laneEnergy(during, "Q")).toBeGreaterThan(laneEnergy(later, "Q"));
  });
});

describe("ELK progression and scoring", () => {
  it("grades with the classify window and will not advance or double-count", () => {
    const correct = gradeElkProgress(initialElkProgress(), "one", 400);
    expect(correct.grade?.correct).toBe(true);
    expect(correct.grade?.points).toBe(
      gradeAnswer({ primaryId: "one", answerId: "one", elapsedMs: 400, streak: 0 }).points,
    );
    const again = gradeElkProgress(correct.progress, "two", 100);
    expect(again.grade).toBeNull();
    expect(again.progress.stats.attempted).toBe(1);

    const wrong = gradeElkProgress(initialElkProgress(), "two", 100);
    expect(wrong.grade?.reason).toBe("incorrect");
    expect(wrong.progress.stats.points).toBe(0);
    expect(wrong.progress.stats.streak).toBe(0);

    const late = gradeElkProgress(initialElkProgress(), "one", 2001);
    expect(late.grade?.reason).toBe("timeout");
    expect(late.progress.stats.points).toBe(0);

    expect(advanceElkProgress(initialElkProgress())).toEqual(initialElkProgress());
  });

  it("walks the ten scenarios in order and scores a pass only when every trace is right", () => {
    let progress = initialElkProgress();
    expect(scenarioStatus(progress, 1)).toBe("locked");
    expect(scenarioStatus(progress, 0)).toBe("current");

    for (const scenario of ELK_SCENARIOS) {
      expect(progress.scenarioIndex).toBe(scenario.number - 1);
      for (const question of scenario.questions) {
        const answer = questionAnswer(scenario, question);
        expect(question.choices.map((choice) => choice.id)).toContain(answer);
        const graded = gradeElkProgress(progress, answer, 500);
        expect(graded.grade?.correct).toBe(true);
        progress = advanceElkProgress(graded.progress);
      }
    }

    expect(progress.done).toBe(true);
    expect(progress.stats.correct).toBe(progress.stats.attempted);
    ELK_SCENARIOS.forEach((_, index) => {
      expect(scenarioPassed(progress, index)).toBe(true);
      expect(scenarioStatus(progress, index)).toBe("done");
    });
    expect(advanceElkProgress(progress).done).toBe(true);
  });

  it("fails a scenario that was answered wrong and still unlocks the next one", () => {
    let progress = playScenario(initialElkProgress(), 0, false);
    expect(scenarioPassed(progress, 0)).toBe(false);
    expect(progress.scenarioIndex).toBe(1);
    expect(scenarioStatus(progress, 0)).toBe("done");
    expect(scenarioStatus(progress, 1)).toBe("current");
    expect(scenarioStatus(progress, 2)).toBe("locked");
    progress = playScenario(progress, 1, true);
    expect(scenarioPassed(progress, 1)).toBe(true);
  });

  it("maps tiers onto the existing difficulties and coarsens the card", () => {
    expect(tierDifficulty(1)).toBe("recruit");
    expect(tierDifficulty(2)).toBe("operator");
    expect(tierDifficulty(3)).toBe("lead");
    const card = scenarioByNumber(1)?.frame.card ?? null;
    expect(visibleCard(card, "recruit").length).toBeGreaterThan(
      visibleCard(card, "operator").length,
    );
    expect(visibleCard(card, "lead")).toEqual([]);
    expect(visibleCard(card, "recruit").join(" ")).toMatch(/Long, nearly fixed/);
  });
});

function playScenario(progress: ElkProgress, index: number, correct: boolean): ElkProgress {
  const scenario = ELK_SCENARIOS[index];
  if (!scenario) throw new Error("missing scenario");
  let next = progress;
  for (const question of scenario.questions) {
    const answer = correct ? questionAnswer(scenario, question) : "not-a-choice";
    const graded = gradeElkProgress(next, answer, 800);
    next = advanceElkProgress(graded.progress);
  }
  return next;
}
