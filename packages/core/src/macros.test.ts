import { describe, expect, test } from "vitest";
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
