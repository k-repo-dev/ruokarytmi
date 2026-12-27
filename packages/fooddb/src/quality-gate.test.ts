import type { Exclusions } from "@ruokarytmi/core";
import { expect, test } from "vitest";
import {
  caseTargets,
  GATE_CASES,
  GATE_MIN_ON_TARGET,
  onTargetShare,
  runExclusionGate,
  runQualityGate,
} from "./quality-gate";
import { loadRecipeLibrary } from "./recipe-library";
import { lookup } from "./test-data";

test("case targets match #2's reference table (D at maintenance)", () => {
  expect(GATE_CASES.map((c) => caseTargets(c).kcal)).toEqual([2620, 2000, 2670, 1120, 3660, 2790]);
  const [caseA] = GATE_CASES;
  if (!caseA) throw new Error("no cases");
  expect(caseTargets(caseA)).toEqual({ kcal: 2620, proteinG: 176, fatG: 73, carbG: 315 });
});

test("planner quality gate: cases A–F × 3 diets × 5 seeds, ≥ 90% of days on target", () => {
  const rows = runQualityGate(loadRecipeLibrary(), lookup);
  const failing = rows
    .filter((r) => r.onTarget.some((n) => n < 7))
    .map((r) => `${r.caseName} ${r.diet}: ${r.onTarget.join(" ")}`);
  const share = onTargetShare(rows);
  expect(
    share,
    `on target ${(share * 100).toFixed(1)}%; weeks with misses:\n${failing.join("\n")}`,
  ).toBeGreaterThanOrEqual(GATE_MIN_ON_TARGET);
}, 60_000);

test.each<[string, Exclusions]>([
  ["everything without gluten", { diet: "omnivore", allergens: ["gluten"] }],
  ["vegan without soy", { diet: "vegan", allergens: ["soy"] }],
])(
  "planner quality gate: case A × 5 seeds, enough days on target: %s",
  (_, exclusions) => {
    const row = runExclusionGate(exclusions, loadRecipeLibrary(), lookup);
    expect(
      onTargetShare([row]),
      `on-target days: ${row.onTarget.join(" ")}`,
    ).toBeGreaterThanOrEqual(GATE_MIN_ON_TARGET);
  },
  60_000,
);
