import * as fc from "fast-check";
import { expect, test } from "vitest";
import {
  ACTIVITY_FACTOR,
  type ActivityLevel,
  type GoalPercent,
  bmrKcal,
  targetKcal,
  tdeeKcal,
} from "./energy";
import { macroTargets } from "./macros";
import { type Profile, ProfileSchema, allowedGoals } from "./profile";

const inRange = (min: number, max: number) => fc.double({ min, max, noNaN: true });

/** Valid profiles (E7); about half carry a protein override, often exactly 2.2 g/kg. */
const profile: fc.Arbitrary<Profile> = fc.record(
  {
    sex: fc.constantFrom("male", "female", "average"),
    ageYears: fc.integer({ min: 18, max: 100 }),
    heightCm: inRange(130, 230),
    weightKg: inRange(35, 250),
    activity: fc.constantFrom(...(Object.keys(ACTIVITY_FACTOR) as ActivityLevel[])),
    goal: fc.constantFrom<GoalPercent>(-10, -5, 0, 5, 10),
    proteinGPerKg: fc.oneof(fc.constant(2.2), inRange(1.6, 2.2)),
    pregnantOrBreastfeeding: fc.boolean(),
  },
  {
    requiredKeys: [
      "sex",
      "ageYears",
      "heightCm",
      "weightKg",
      "activity",
      "goal",
      "pregnantOrBreastfeeding",
    ],
  },
);

test("every valid profile and every allowed goal gives ok macros", async () => {
  await fc.assert(
    fc.property(profile, (p) => {
      expect(ProfileSchema.safeParse(p).success).toBe(true);
      const tdee = tdeeKcal(bmrKcal(p), p.activity);
      for (const goal of allowedGoals(p)) {
        const kcal = targetKcal(tdee, goal);
        expect(macroTargets({ ...p, kcal, goal }).ok).toBe(true);
      }
    }),
  );
});
