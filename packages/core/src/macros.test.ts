import { describe, expect, test } from "vitest";
import { referenceWeightKg } from "./macros";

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
