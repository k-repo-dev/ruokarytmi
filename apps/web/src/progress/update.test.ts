import { describe, expect, test } from "vitest";
import { allowedWeekGoal, weekTargets } from "../plan";
import type { PhaseRecord } from "../storage";
import { SAMPLES } from "../storage/storage.fixtures";
import { weeklyUpdate } from "./update";

const TODAY = "2027-01-04";
const phase: PhaseRecord = { goal: -10, schedule: [0, -5, -10], weekIndex: 0 };
const weighIns = [
  { date: "2026-12-29", kg: 80 },
  { date: "2027-01-01", kg: 79 },
  { date: "2027-01-04", kg: 78 },
];
const input = { profile: SAMPLES.profile, phase, plans: [SAMPLES.plans], weighIns, today: TODAY };

describe("weeklyUpdate", () => {
  test("3 weigh-ins: the weight is their average and the schedule moves one week", () => {
    const update = weeklyUpdate(input);
    expect(update?.profile).toEqual({
      ...SAMPLES.profile,
      profile: { ...SAMPLES.profile.profile, weightKg: 79 },
    });
    expect(update?.phase).toEqual({
      ...phase,
      weekIndex: 1,
      lastUpdate: { date: TODAY, recomputed: true },
    });
  });

  test("2 weigh-ins: the weight stays, the schedule still moves", () => {
    const update = weeklyUpdate({ ...input, weighIns: weighIns.slice(1) });
    expect(update?.profile).toEqual(SAMPLES.profile);
    expect(update?.phase.weekIndex).toBe(1);
    expect(update?.phase.lastUpdate).toEqual({ date: TODAY, recomputed: false });
  });

  test("the last week of the schedule repeats", () => {
    const last = { ...phase, weekIndex: 2 };
    expect(weeklyUpdate({ ...input, phase: last })?.phase.weekIndex).toBe(2);
  });

  test("nothing for the first plan, nor twice on the same day", () => {
    expect(weeklyUpdate({ ...input, plans: [] })).toBeNull();
    expect(weeklyUpdate({ ...input, today: SAMPLES.plans.weekStart })).toBeNull();
    const done = { ...phase, lastUpdate: { date: TODAY, recomputed: true } };
    expect(weeklyUpdate({ ...input, phase: done })).toBeNull();
  });
});

describe("allowedWeekGoal", () => {
  const profile = (weightKg: number) => ({
    ...SAMPLES.profile,
    profile: {
      ...SAMPLES.profile.profile,
      ageYears: 60,
      heightCm: 165,
      activity: "sedentary" as const,
      sex: "average" as const,
      weightKg,
    },
  });
  const at = (weekIndex: number) => ({ ...phase, weekIndex });

  test("a deficit under the floor gives way to the nearest allowed goal", () => {
    // Target at 60 kg is exactly the 1,350 kcal floor at −10% (#4).
    expect(allowedWeekGoal(profile(60), at(2))).toBe(-10);
    expect(allowedWeekGoal(profile(58), at(2))).toBe(-5);
    expect(allowedWeekGoal(profile(50), at(2))).toBe(0);
    expect(weekTargets(profile(58), at(2))).toEqual(weekTargets(profile(58), at(1)));
  });

  test("an allowed goal stays, also a surplus", () => {
    expect(allowedWeekGoal(profile(50), { goal: 10, schedule: [10], weekIndex: 0 })).toBe(10);
  });
});
