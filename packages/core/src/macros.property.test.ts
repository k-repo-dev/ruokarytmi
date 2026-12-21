import * as fc from "fast-check";
import { expect, test } from "vitest";
import {
  ACTIVITY_FACTOR,
  type ActivityLevel,
  type FormulaSex,
  type GoalPercent,
  bmrKcal,
  targetKcal,
  tdeeKcal,
} from "./energy";
import { macroTargets } from "./macros";

// Profile ranges from E7; protein override range from E9.
const inRange = (min: number, max: number) => fc.double({ min, max, noNaN: true });
const input = fc
  .record({
    sex: fc.constantFrom<FormulaSex>("male", "female", "average"),
    ageYears: inRange(18, 100),
    weightKg: inRange(35, 250),
    heightCm: inRange(130, 230),
    activity: fc.constantFrom(...(Object.keys(ACTIVITY_FACTOR) as ActivityLevel[])),
    goal: fc.constantFrom<GoalPercent>(-10, -5, 0, 5, 10),
    proteinGPerKg: inRange(1.6, 2.2),
  })
  .map((p) => ({
    ...p,
    kcal: targetKcal(tdeeKcal(bmrKcal(p), p.activity), p.goal),
  }));

test("4P + 9F + 4C is within ±5 kcal of the target (E9d)", async () => {
  await fc.assert(
    fc.property(input, (p) => {
      const r = macroTargets(p);
      fc.pre(r.ok);
      const { proteinG, fatG, carbG } = r.targets;
      expect(Math.abs(4 * proteinG + 9 * fatG + 4 * carbG - p.kcal)).toBeLessThanOrEqual(5);
    }),
    // Counterexample found by fast-check, always checked: 68 P, 84 F, 497 C = 3016 kcal.
    {
      examples: [
        [
          {
            sex: "male",
            ageYears: 18,
            weightKg: 85.61627140974959,
            heightCm: 130.00000000000009,
            activity: "active",
            goal: 10,
            proteinGPerKg: 1.6,
            kcal: 3010,
          },
        ],
      ],
    },
  );
});
