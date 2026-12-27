import { describe, expect, test } from "vitest";
import { bmrKcal, targetKcal, tdeeKcal } from "./energy";
import type { Profile } from "./profile";
import {
  expectedKgPerWeek,
  movingAverage7,
  sevenDayAverage,
  tooFast,
  trendKgPerWeek,
  weeklyAverages,
  weeklyRecompute,
} from "./progress";

const CASE_A: Profile = {
  sex: "male",
  ageYears: 30,
  heightCm: 180,
  weightKg: 80,
  activity: "moderate",
  goal: -5,
  pregnantOrBreastfeeding: false,
};

/** 2026-12-07 is a Monday. */
const WEIGH_INS = [
  { date: "2026-12-14", kg: 79 },
  { date: "2026-12-07", kg: 81 },
  { date: "2026-12-09", kg: 80 },
  { date: "2026-12-13", kg: 79 },
];

describe("movingAverage7", () => {
  test("averages 7 calendar days at each weigh-in, from the 7th day on", () => {
    expect(movingAverage7(WEIGH_INS)).toEqual([
      { date: "2026-12-13", kg: 80 },
      { date: "2026-12-14", kg: (80 + 79 + 79) / 3 },
    ]);
  });

  test("is empty without weigh-ins and in the first 6 days", () => {
    expect(movingAverage7([])).toEqual([]);
    expect(movingAverage7([{ date: "2026-12-07", kg: 80 }])).toEqual([]);
  });

  test("after a break, only the days in the window count", () => {
    const later = [...WEIGH_INS, { date: "2027-02-01", kg: 75 }];
    expect(movingAverage7(later).at(-1)).toEqual({ date: "2027-02-01", kg: 75 });
  });
});

test("sevenDayAverage includes the 6th day before and not the 7th; null when empty", () => {
  expect(sevenDayAverage(WEIGH_INS, "2026-12-13")).toBe(80);
  expect(sevenDayAverage(WEIGH_INS, "2026-12-15")).toBe((80 + 79 + 79) / 3);
  expect(sevenDayAverage(WEIGH_INS, "2026-12-21")).toBeNull();
});

test("weeklyAverages groups Monday to Sunday, also across a year end", () => {
  expect(weeklyAverages(WEIGH_INS)).toEqual([
    { weekStart: "2026-12-07", kg: 80 },
    { weekStart: "2026-12-14", kg: 79 },
  ]);
  expect(
    weeklyAverages([
      { date: "2026-12-31", kg: 80 },
      { date: "2027-01-03", kg: 78 },
    ]),
  ).toEqual([{ weekStart: "2026-12-28", kg: 79 }]);
  expect(weeklyAverages([])).toEqual([]);
});

test("case A expects about −0.13 kg a week", () => {
  const tdee = tdeeKcal(bmrKcal(CASE_A), CASE_A.activity);
  expect(expectedKgPerWeek(targetKcal(tdee, CASE_A.goal), tdee)).toBeCloseTo(-0.13, 2);
});

describe("trendKgPerWeek", () => {
  test("compares the latest average with the one a week earlier", () => {
    const averages = [
      { date: "2026-12-12", kg: 90 },
      { date: "2026-12-13", kg: 80.6 },
      { date: "2026-12-17", kg: 70 },
      { date: "2026-12-20", kg: 80.1 },
    ];
    expect(trendKgPerWeek(averages)).toBeCloseTo(-0.5, 10);
  });

  test("scales a longer gap to a week", () => {
    const averages = [
      { date: "2026-12-06", kg: 81 },
      { date: "2026-12-20", kg: 80 },
    ];
    expect(trendKgPerWeek(averages)).toBeCloseTo(-0.5, 10);
  });

  test("is null without an average at least 7 days older", () => {
    expect(trendKgPerWeek([])).toBeNull();
    expect(
      trendKgPerWeek([
        { date: "2026-12-14", kg: 81 },
        { date: "2026-12-20", kg: 80 },
      ]),
    ).toBeNull();
  });
});

describe("tooFast", () => {
  test("exactly 1% two weeks in a row is not too fast; just over is", () => {
    expect(tooFast([-0.8, -0.8], 80)).toBe(false);
    expect(tooFast([79.2 - 80, 78.4 - 79.2], 80)).toBe(false);
    expect(tooFast([-0.81, -0.81], 80)).toBe(true);
  });

  test("needs both of the last two weeks, and only looks at those", () => {
    expect(tooFast([-0.9], 80)).toBe(false);
    expect(tooFast([-0.9, -0.5], 80)).toBe(false);
    expect(tooFast([-0.5, -0.9], 80)).toBe(false);
    expect(tooFast([0.2, -0.9, -0.9], 80)).toBe(true);
    expect(tooFast([-0.9, -0.9, 0], 80)).toBe(false);
  });

  test("a gain is never too fast", () => {
    expect(tooFast([2, 2], 80)).toBe(false);
  });
});

describe("weeklyRecompute", () => {
  const three = [
    { date: "2026-12-14", kg: 81 },
    { date: "2026-12-17", kg: 80 },
    { date: "2026-12-20", kg: 79 },
  ];

  test("3 weigh-ins in the last 7 days give their average", () => {
    expect(weeklyRecompute(CASE_A, three, "2026-12-20")).toEqual({
      recomputed: true,
      weightKg: 80,
    });
  });

  test("2 do not: too old and later ones don't count", () => {
    const tooFew = { recomputed: false, reason: "tooFewWeighIns" };
    expect(weeklyRecompute(CASE_A, three.slice(1), "2026-12-20")).toEqual(tooFew);
    expect(weeklyRecompute(CASE_A, three, "2026-12-21")).toEqual(tooFew);
    expect(weeklyRecompute(CASE_A, three, "2026-12-19")).toEqual(tooFew);
  });
});
