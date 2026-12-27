import { describe, expect, test } from "vitest";
import { chartData, dateLabels, RANGES, weightTicks } from "./chart";

const TODAY = "2026-12-27";
/** A weigh-in every day from 1 September. */
const LONG = Array.from({ length: 118 }, (_, i) => ({
  date: new Date(Date.UTC(2026, 8, 1 + i)).toISOString().slice(0, 10),
  kg: 85 - i / 20,
}));

describe("chartData", () => {
  test("week and month plot the weigh-ins of the last 7 and 30 days with their averages", () => {
    const week = chartData(LONG, "week", TODAY);
    expect(week.kind).toBe("daily");
    expect(week.dots.map((d) => d.date)).toEqual(LONG.slice(-7).map((w) => w.date));
    expect(week.line).toHaveLength(7);
    const month = chartData(LONG, "month", TODAY);
    expect(month.dots).toHaveLength(30);
    expect(month.dots[0]?.date).toBe("2026-11-28");
  });

  test("longer ranges plot weekly averages, also of the week the range starts in", () => {
    const three = chartData(LONG, "threeMonths", TODAY);
    expect(three.kind).toBe("weekly");
    expect(three.dots[0]?.date).toBe("2026-09-28");
    expect(three.dots.at(-1)?.date).toBe("2026-12-21");
    expect(chartData(LONG, "year", TODAY).dots[0]?.date).toBe("2026-08-31");
  });

  test("all is daily up to 30 days of tracking, then weekly", () => {
    expect(chartData(LONG.slice(-30), "all", TODAY).kind).toBe("daily");
    expect(chartData(LONG.slice(-31), "all", TODAY).kind).toBe("weekly");
  });

  test("no weigh-ins give an empty chart in every range", () => {
    for (const range of RANGES) expect(chartData([], range, TODAY).dots).toEqual([]);
  });
});

test("weightTicks surround the values with 2 to 5 round steps", () => {
  expect(weightTicks([79.6, 80.9])).toEqual([79.5, 80, 80.5, 81]);
  expect(weightTicks([80])).toEqual([80, 80.5]);
  expect(weightTicks([70, 80])).toEqual([70, 75, 80]);
  expect(weightTicks([35, 250])).toEqual([0, 100, 200, 300]);
});

test("dateLabels gives first, middle and last without repeats", () => {
  expect(dateLabels("2026-12-07", "2026-12-20")).toEqual([
    "2026-12-07",
    "2026-12-14",
    "2026-12-20",
  ]);
  expect(dateLabels("2026-12-20", "2026-12-20")).toEqual(["2026-12-20"]);
});
