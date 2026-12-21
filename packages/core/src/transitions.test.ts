import { describe, expect, test } from "vitest";
import type { GoalPercent } from "./energy";
import { previousPhaseToGoal, transitionSchedule } from "./transitions";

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

describe("viaMaintenance", () => {
  test.each<[GoalPercent, GoalPercent, number | undefined, GoalPercent[]]>([
    [10, -10, undefined, [0, 0, -10]],
    [-5, 5, undefined, [0, 0, 5]],
    [10, -5, undefined, [0, 0, -5]],
    [-10, 10, 3, [0, 0, 0, 10]],
    [5, -5, 1, [0, -5]],
    [10, -10, 0, [-10]],
    [10, 5, undefined, [5]],
    [-10, -5, undefined, [-5]],
    [10, 0, undefined, [5, 0]],
    [0, -10, undefined, [-5, -10]],
    [5, 5, undefined, [5]],
    [0, 0, undefined, [0]],
  ])("%d → %d, %s maintenance weeks, gives %j", (from, to, weeks, expected) => {
    expect(transitionSchedule(from, to, "viaMaintenance", weeks)).toEqual(expected);
  });
});

describe("previousPhaseToGoal", () => {
  test.each([
    ["gaining", 5],
    ["maintaining", 0],
    ["losing", -5],
    ["unknown", 0],
  ] as const)("%s → %d", (answer, goal) => {
    expect(previousPhaseToGoal(answer)).toBe(goal);
  });
});
