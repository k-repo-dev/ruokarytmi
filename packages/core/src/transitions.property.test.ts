import * as fc from "fast-check";
import { expect, test } from "vitest";
import type { GoalPercent } from "./energy";
import { transitionSchedule } from "./transitions";

const goal = fc.constantFrom<GoalPercent>(-10, -5, 0, 5, 10);

test("gradual: the last entry is `to`", async () => {
  await fc.assert(
    fc.property(goal, goal, (from, to) => {
      expect(transitionSchedule(from, to, "gradual").at(-1)).toBe(to);
    }),
  );
});

test("gradual: neighbouring entries differ by exactly 5", async () => {
  await fc.assert(
    fc.property(goal, goal, (from, to) => {
      const s = transitionSchedule(from, to, "gradual");
      for (let i = 1; i < s.length; i++) {
        expect(Math.abs((s[i] ?? NaN) - (s[i - 1] ?? NaN))).toBe(5);
      }
    }),
  );
});

test("gradual: length is |from − to| / 5, at least 1", async () => {
  await fc.assert(
    fc.property(goal, goal, (from, to) => {
      expect(transitionSchedule(from, to, "gradual")).toHaveLength(
        Math.max(1, Math.abs(from - to) / 5),
      );
    }),
  );
});

test("viaMaintenance: the last entry is `to`, for 0–4 maintenance weeks", async () => {
  await fc.assert(
    fc.property(goal, goal, fc.integer({ min: 0, max: 4 }), (from, to, weeks) => {
      expect(transitionSchedule(from, to, "viaMaintenance", weeks).at(-1)).toBe(to);
    }),
  );
});
