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

// Profile ranges from E7.
const AGE = { min: 18, max: 100 };
const HEIGHT = { min: 130, max: 230 };
const WEIGHT = { min: 35, max: 250 };
const GOALS: readonly GoalPercent[] = [-10, -5, 0, 5, 10];

const inRange = (r: { min: number; max: number }) => fc.double({ ...r, noNaN: true });
const sex = fc.constantFrom<FormulaSex>("male", "female", "average");
const activity = fc.constantFrom(...(Object.keys(ACTIVITY_FACTOR) as ActivityLevel[]));
const goal = fc.constantFrom(...GOALS);
const profile = fc.record({
  sex,
  ageYears: inRange(AGE),
  weightKg: inRange(WEIGHT),
  heightCm: inRange(HEIGHT),
});

/** Two values in range, the second larger by at least 0.1. */
const ordered = (r: { min: number; max: number }) =>
  fc
    .tuple(inRange(r), inRange(r))
    .map(([a, b]) => [Math.min(a, b), Math.max(a, b)] as const)
    .filter(([a, b]) => b - a >= 0.1);

test("BMR rises with weight", async () => {
  await fc.assert(
    fc.property(profile, ordered(WEIGHT), (p, [lo, hi]) => {
      expect(bmrKcal({ ...p, weightKg: hi })).toBeGreaterThan(bmrKcal({ ...p, weightKg: lo }));
    }),
  );
});

test("BMR rises with height", async () => {
  await fc.assert(
    fc.property(profile, ordered(HEIGHT), (p, [lo, hi]) => {
      expect(bmrKcal({ ...p, heightCm: hi })).toBeGreaterThan(bmrKcal({ ...p, heightCm: lo }));
    }),
  );
});

test("BMR falls with age", async () => {
  await fc.assert(
    fc.property(profile, ordered(AGE), (p, [lo, hi]) => {
      expect(bmrKcal({ ...p, ageYears: hi })).toBeLessThan(bmrKcal({ ...p, ageYears: lo }));
    }),
  );
});

test("TDEE is at least BMR", async () => {
  await fc.assert(
    fc.property(profile, activity, (p, a) => {
      const bmr = bmrKcal(p);
      expect(tdeeKcal(bmr, a)).toBeGreaterThanOrEqual(bmr);
    }),
  );
});

test("the target is a multiple of 10", async () => {
  await fc.assert(
    fc.property(profile, activity, goal, (p, a, g) => {
      expect(targetKcal(tdeeKcal(bmrKcal(p), a), g) % 10).toBe(0);
    }),
  );
});

test("a higher goal never gives a lower target", async () => {
  await fc.assert(
    fc.property(profile, activity, (p, a) => {
      const tdee = tdeeKcal(bmrKcal(p), a);
      const targets = GOALS.map((g) => targetKcal(tdee, g));
      for (let i = 1; i < targets.length; i++) {
        expect(targets[i]).toBeGreaterThanOrEqual(targets[i - 1] ?? -Infinity);
      }
    }),
  );
});
