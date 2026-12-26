import type { DayPlan } from "@ruokarytmi/core";
import { describe, expect, test } from "vitest";
import type { PlanRecord } from "../storage";
import { dayCheck, findDay, isoWeek, neighbours } from "./day";

const day = (date: string, kcal = 2620): DayPlan => ({
  date,
  meals: [],
  totals: { kcal, proteinG: 176, fatG: 73, carbG: 315 },
  status: { kind: "onTarget" },
});
const plan = (weekStart: string, dates: string[]): PlanRecord => ({
  weekStart,
  plan: { days: dates.map((d) => day(d)), emptySlots: [] },
  fixed: {},
});

describe("findDay and neighbours", () => {
  const a = plan("2026-12-20", ["2026-12-20", "2026-12-21", "2026-12-22"]);
  const b = plan("2026-12-22", ["2026-12-22", "2026-12-23"]);

  test("the latest plan wins for a date two plans share", () => {
    expect(findDay([a, b], "2026-12-22")?.record).toBe(b);
    expect(findDay([b, a], "2026-12-21")).toMatchObject({ record: a, dayIndex: 1 });
    expect(findDay([a, b], "2026-12-24")).toBeNull();
  });

  test("previous and next are the nearest planned dates, also from outside the plans", () => {
    expect(neighbours([a, b], "2026-12-21")).toEqual({
      previous: "2026-12-20",
      next: "2026-12-22",
    });
    expect(neighbours([a, b], "2026-12-20")).toEqual({ previous: null, next: "2026-12-21" });
    expect(neighbours([a, b], "2026-12-30")).toEqual({ previous: "2026-12-23", next: null });
    expect(neighbours([], "2026-12-30")).toEqual({ previous: null, next: null });
  });
});

test("dayCheck: the mockup day is on target at +0.7% kcal and −10 g protein", () => {
  const d = {
    ...day("2026-12-21", 2638),
    totals: { kcal: 2638, proteinG: 166, fatG: 73, carbG: 314 },
  };
  const c = dayCheck(d, { kcal: 2620, proteinG: 176, fatG: 73, carbG: 315 });
  expect(c.kcalOk && c.proteinOk).toBe(true);
  expect(c.kcalDiffPct).toBeCloseTo(0.687, 3);
  expect(c.proteinDiffG).toBe(-10);
});

test.each([
  ["2026-12-21", 52],
  ["2026-12-28", 53],
  ["2027-01-04", 1],
  ["2026-01-01", 1],
  ["2025-12-29", 1],
])("isoWeek(%s) = %i", (date, week) => {
  expect(isoWeek(date)).toBe(week);
});
