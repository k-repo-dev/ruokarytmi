import { describe, expect, test } from "vitest";
import {
  type ActivityLevel,
  type FormulaSex,
  type GoalPercent,
  bmrKcal,
  roundHalfUp,
  targetKcal,
  tdeeKcal,
} from "./energy";

/** The reference table gives BMR and TDEE to 2 decimals, halves up. */
const cents = (v: number) => Math.round(v * 100) / 100;

describe("reference cases (E11)", () => {
  const cases: [
    string,
    FormulaSex,
    number,
    number,
    number,
    ActivityLevel,
    GoalPercent,
    number,
    number,
    number,
  ][] = [
    ["A", "male", 30, 80, 180, "moderate", -5, 1780.0, 2759.0, 2620],
    ["B", "female", 25, 62, 168, "light", 5, 1384.0, 1903.0, 2000],
    ["C", "average", 40, 75, 172, "active", 0, 1547.0, 2668.58, 2670],
    ["D", "female", 75, 50, 155, "sedentary", -10, 932.75, 1119.3, 1010],
    ["E", "male", 22, 70, 185, "veryActive", 10, 1751.25, 3327.38, 3660],
    ["F", "male", 35, 130, 180, "light", -10, 2255.0, 3100.63, 2790],
  ];

  test.each(cases)(
    "case %s",
    (_, sex, ageYears, weightKg, heightCm, activity, goal, bmr, tdee, target) => {
      const actualBmr = bmrKcal({ sex, ageYears, weightKg, heightCm });
      const actualTdee = tdeeKcal(actualBmr, activity);
      expect(cents(actualBmr)).toBe(bmr);
      expect(cents(actualTdee)).toBe(tdee);
      expect(targetKcal(actualTdee, goal)).toBe(target);
    },
  );
});

describe("roundHalfUp", () => {
  test.each([
    [2621.05, 2620],
    [2625, 2630],
    [1353.51, 1350],
  ])("%d to the nearest 10 is %d", (value, expected) => {
    expect(roundHalfUp(value, 10)).toBe(expected);
  });
});
