import { describe, expect, test } from "vitest";
import type { GoalPercent } from "./energy";
import { transitionSchedule } from "./transitions";

describe("gradual", () => {
  test.each<[GoalPercent, GoalPercent, GoalPercent[]]>([
    [-10, -10, [-10]],
    [-10, -5, [-5]],
    [-10, 0, [-5, 0]],
    [-10, 5, [-5, 0, 5]],
    [-10, 10, [-5, 0, 5, 10]],
    [-5, -10, [-10]],
    [-5, -5, [-5]],
    [-5, 0, [0]],
    [-5, 5, [0, 5]],
    [-5, 10, [0, 5, 10]],
    [0, -10, [-5, -10]],
    [0, -5, [-5]],
    [0, 0, [0]],
    [0, 5, [5]],
    [0, 10, [5, 10]],
    [5, -10, [0, -5, -10]],
    [5, -5, [0, -5]],
    [5, 0, [0]],
    [5, 5, [5]],
    [5, 10, [10]],
    [10, -10, [5, 0, -5, -10]],
    [10, -5, [5, 0, -5]],
    [10, 0, [5, 0]],
    [10, 5, [5]],
    [10, 10, [10]],
  ])("%d → %d gives %j", (from, to, expected) => {
    expect(transitionSchedule(from, to, "gradual")).toEqual(expected);
  });
});
