import { addDays, type GoalPercent } from "@ruokarytmi/core";
import { describe, expect, test } from "vitest";
import { SAMPLES } from "../storage/storage.fixtures";
import type { ProgressData } from "./data";
import { progressSummary } from "./summary";

const TODAY = "2026-12-28";

/** Case A with a daily weigh-in over 3 weeks, changing by `perWeek` to 80 kg today. */
function data(perWeek: number, goal: GoalPercent = -5): ProgressData {
  return {
    today: TODAY,
    profile: {
      ...SAMPLES.profile,
      profile: {
        sex: "male",
        ageYears: 30,
        heightCm: 180,
        weightKg: 80,
        activity: "moderate",
        goal,
        pregnantOrBreastfeeding: false,
      },
    },
    phase: { goal, schedule: [goal], weekIndex: 0 },
    plans: [],
    weighIns: Array.from({ length: 21 }, (_, i) => ({
      date: addDays(TODAY, i - 20),
      kg: 80 + ((i - 20) / 7) * perWeek,
    })),
  };
}

describe("progressSummary", () => {
  test("case A: the average, the trend and the expected −0.13 kg a week", () => {
    const s = progressSummary(data(-0.7));
    expect(s.averageKg).toBeCloseTo(80.3, 10);
    expect(s.recentCount).toBe(7);
    expect(s.trendKg).toBeCloseTo(-0.7, 10);
    expect(s.expectedKg).toBeCloseTo(-0.13, 2);
  });

  test.each<[number, GoalPercent, string]>([
    [-0.2, -5, "close"],
    [-0.5, -5, "losingFaster"],
    [0.2, -5, "higher"],
    [-0.4, 0, "lower"],
    [-0.9, -5, "tooFast"],
    [-0.9, 5, "tooFast"],
  ])("a change of %d kg a week at a goal of %d%% is %s", (perWeek, goal, verdict) => {
    expect(progressSummary(data(perWeek, goal)).verdict).toBe(verdict);
  });

  test("no trend without old enough or recent weigh-ins", () => {
    const d = data(-0.9);
    const short = progressSummary({ ...d, weighIns: d.weighIns.slice(-13) });
    expect(short).toMatchObject({ trendKg: null, verdict: "noTrend" });
    const old = progressSummary({ ...d, today: addDays(TODAY, 7) });
    expect(old).toMatchObject({ averageKg: null, trendKg: null, verdict: "noTrend" });
  });

  test("the next update is the day after the plan that holds today", () => {
    expect(progressSummary({ ...data(0), plans: [SAMPLES.plans] }).nextUpdate).toBe("2026-12-29");
    expect(progressSummary(data(0)).nextUpdate).toBeNull();
  });
});
