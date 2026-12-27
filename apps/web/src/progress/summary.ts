import {
  addDays,
  bmrKcal,
  expectedKgPerWeek,
  movingAverage7,
  sevenDayAverage,
  tdeeKcal,
  tooFast,
  trendKgPerWeek,
} from "@ruokarytmi/core";
import { weekTargets } from "../plan";
import { findDay } from "../today/day";
import type { ProgressData } from "./data";

/** How far the trend may be from the expected rate and still count as close, in kg per week. */
const CLOSE_KG = 0.25;

export type Verdict = "tooFast" | "noTrend" | "close" | "losingFaster" | "lower" | "higher";

export interface ProgressSummary {
  /** The average of the last 7 days up to today; null without weigh-ins in them. */
  averageKg: number | null;
  recentCount: number;
  trendKg: number | null;
  expectedKg: number | null;
  verdict: Verdict;
  /** The first day after the plan that holds today; null when no plan does. */
  nextUpdate: string | null;
}

/** The changes between the 7-day averages two weeks ago, a week ago and today; [] if one lacks. */
function weeklyChanges(weighIns: ProgressData["weighIns"], today: string): number[] {
  const [a, b, c] = [-14, -7, 0].map((d) => sevenDayAverage(weighIns, addDays(today, d)));
  return a == null || b == null || c == null ? [] : [b - a, c - b];
}

/** What the weigh-ins show against the estimate (G3, G4). It never changes the targets. */
export function progressSummary(data: ProgressData): ProgressSummary {
  const { profile, phase, plans, weighIns, today } = data;
  const averageKg = sevenDayAverage(weighIns, today);
  const trendKg = averageKg === null ? null : trendKgPerWeek(movingAverage7(weighIns));
  const targets = profile && phase ? weekTargets(profile, phase) : null;
  const expectedKg =
    profile && targets
      ? expectedKgPerWeek(
          targets.kcal,
          tdeeKcal(bmrKcal(profile.profile), profile.profile.activity),
        )
      : null;

  const verdict = (): Verdict => {
    if (averageKg !== null && tooFast(weeklyChanges(weighIns, today), averageKg)) return "tooFast";
    if (trendKg === null || expectedKg === null) return "noTrend";
    const diff = trendKg - expectedKg;
    if (Math.abs(diff) <= CLOSE_KG) return "close";
    if (diff > 0) return "higher";
    return expectedKg < 0 ? "losingFaster" : "lower";
  };

  const lastDay = findDay(plans, today)?.record.plan.days.at(-1)?.date;
  const from = addDays(today, -6);
  return {
    averageKg,
    recentCount: weighIns.filter((w) => w.date >= from && w.date <= today).length,
    trendKg,
    expectedKg,
    verdict: verdict(),
    nextUpdate: lastDay === undefined ? null : addDays(lastDay, 1),
  };
}
