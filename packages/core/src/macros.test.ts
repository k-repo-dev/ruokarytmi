import { describe, expect, test } from "vitest";
import { type GoalPercent, bmrKcal, targetKcal, tdeeKcal } from "./energy";
import { macroTargets, referenceWeightKg } from "./macros";

describe("referenceWeightKg", () => {
  test("is body weight below BMI 30", () => {
    expect(referenceWeightKg(80, 180)).toBe(80);
  });

  test("is the BMI-25 weight from BMI 30 (case F: 25 × 1.8² = 81.0 kg)", () => {
    expect(referenceWeightKg(130, 180)).toBeCloseTo(81, 10);
  });

  test("switches at exactly BMI 30", () => {
    expect(referenceWeightKg(30 * 2 * 2, 200)).toBeCloseTo(100, 10);
  });
});

describe("macroTargets", () => {
  test("uses the protein override instead of the goal default", () => {
    const r = macroTargets({
      kcal: 2620,
      weightKg: 80,
      heightCm: 180,
      goal: -5,
      proteinGPerKg: 1.6,
    });
    expect(r).toEqual({ ok: true, targets: { proteinG: 128, fatG: 73, carbG: 363 } });
  });

  test("uses the 0.6 g/kg fat minimum when 25% of kcal is less", () => {
    const r = macroTargets({
      kcal: 1600,
      weightKg: 100,
      heightCm: 190,
      goal: 0,
      proteinGPerKg: 1.6,
    });
    expect(r.ok && r.targets.fatG).toBe(60);
  });

  test("returns carbs_negative without clamping when protein and fat exceed kcal", () => {
    expect(macroTargets({ kcal: 700, weightKg: 100, heightCm: 190, goal: -10 })).toEqual({
      ok: false,
      reason: "carbs_negative",
    });
  });
});

describe("reference macros (E11)", () => {
  const cases: [string, number, number, number, GoalPercent, number, number, number][] = [
    ["A", 2620, 80, 180, -5, 176, 73, 315],
    ["B", 2000, 62, 168, 5, 99, 56, 275],
    ["C", 2670, 75, 172, 0, 135, 74, 366],
    ["D (maintenance)", 1120, 50, 155, 0, 90, 31, 120],
    ["E", 3660, 70, 185, 10, 112, 102, 574],
    ["F", 2790, 130, 180, -10, 178, 78, 344],
  ];

  test.each(cases)("case %s", (_, kcal, weightKg, heightCm, goal, proteinG, fatG, carbG) => {
    expect(macroTargets({ kcal, weightKg, heightCm, goal })).toEqual({
      ok: true,
      targets: { proteinG, fatG, carbG },
    });
  });
});

test("without the deficit floor (#4), a short, old profile near BMI 30 gets carbs_negative", () => {
  const p = { sex: "female" as const, ageYears: 100, weightKg: 50.6, heightCm: 130 };
  const kcal = targetKcal(tdeeKcal(bmrKcal(p), "sedentary"), -10);
  expect(kcal).toBe(710);
  expect(macroTargets({ ...p, kcal, goal: -10, proteinGPerKg: 2.2 })).toEqual({
    ok: false,
    reason: "carbs_negative",
  });
});

test("PR #31 counterexample lands within ±2 kcal: 3010 kcal → 68 / 84 / 496 g", () => {
  const p = { sex: "male" as const, ageYears: 18, weightKg: 85.62, heightCm: 130 };
  const kcal = targetKcal(tdeeKcal(bmrKcal(p), "active"), 10);
  expect(kcal).toBe(3010);
  expect(macroTargets({ ...p, kcal, goal: 10, proteinGPerKg: 1.6 })).toEqual({
    ok: true,
    targets: { proteinG: 68, fatG: 84, carbG: 496 },
  });
});
