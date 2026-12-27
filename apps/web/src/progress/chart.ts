import { addDays, movingAverage7, type WeighIn, weeklyAverages } from "@ruokarytmi/core";

export const RANGES = ["week", "month", "threeMonths", "year", "all"] as const;
export type Range = (typeof RANGES)[number];

const MONTH_DAYS = 30;
const DAYS: Record<Exclude<Range, "all">, number> = {
  week: 7,
  month: MONTH_DAYS,
  threeMonths: 91,
  year: 365,
};

export interface ChartData {
  /** `daily` plots weigh-ins with their 7-day average, `weekly` only weekly averages (G7). */
  kind: "daily" | "weekly";
  dots: WeighIn[];
  line: WeighIn[];
}

/** Days from `from` to `to`, both YYYY-MM-DD. */
export function dayCount(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
}

/**
 * What the chart plots for a range ending today; `weighIns` oldest first. Ranges longer than a
 * month plot weekly averages, each at its week's Monday; "all" does so once the weigh-ins span
 * more than a month.
 */
export function chartData(weighIns: WeighIn[], range: Range, today: string): ChartData {
  const first = weighIns[0]?.date ?? today;
  const from = range === "all" ? first : addDays(today, 1 - DAYS[range]);
  const days = range === "all" ? dayCount(first, today) + 1 : DAYS[range];
  if (days > MONTH_DAYS) {
    const weeks = weeklyAverages(weighIns)
      .filter((w) => addDays(w.weekStart, 6) >= from)
      .map(({ weekStart, kg }) => ({ date: weekStart, kg }));
    return { kind: "weekly", dots: weeks, line: weeks };
  }
  return {
    kind: "daily",
    dots: weighIns.filter((w) => w.date >= from),
    line: movingAverage7(weighIns).filter((a) => a.date >= from),
  };
}

const STEPS = [0.5, 1, 2, 5, 10, 20, 50, 100];
const MAX_TICKS = 5;

/** Evenly spaced kg values around the plotted ones, lowest first: at least 2 and at most 5. */
export function weightTicks(values: number[]): number[] {
  const min = Math.min(...values);
  const max = Math.max(...values);
  for (const step of STEPS) {
    const low = Math.floor(min / step);
    const high = Math.max(Math.ceil(max / step), low + 1);
    if (high - low < MAX_TICKS) {
      return Array.from({ length: high - low + 1 }, (_, i) => (low + i) * step);
    }
  }
  return [Math.floor(min), Math.ceil(max)];
}

/** The dates labelled under the chart: first, middle and last, without repeats. */
export function dateLabels(from: string, to: string): string[] {
  const days = dayCount(from, to);
  return [...new Set([from, addDays(from, Math.round(days / 2)), to])];
}
