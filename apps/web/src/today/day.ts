import { checkDay, type DailyTargets, type DayCheck, type DayPlan } from "@ruokarytmi/core";
import type { PlanRecord } from "../storage";

/** Where a date is in the saved plans: the latest plan that has it. */
export interface DayRef {
  record: PlanRecord;
  dayIndex: number;
  day: DayPlan;
}

export function findDay(plans: PlanRecord[], date: string): DayRef | null {
  const sorted = [...plans].sort((a, b) => (a.weekStart < b.weekStart ? 1 : -1));
  for (const record of sorted) {
    const dayIndex = record.plan.days.findIndex((d) => d.date === date);
    const day = record.plan.days[dayIndex];
    if (day) return { record, dayIndex, day };
  }
  return null;
}

/** The planned dates before and after `date`, nearest first; null at either end. */
export function neighbours(
  plans: PlanRecord[],
  date: string,
): { previous: string | null; next: string | null } {
  const dates = [...new Set(plans.flatMap((p) => p.plan.days.map((d) => d.date)))].sort();
  return {
    previous: dates.filter((d) => d < date).at(-1) ?? null,
    next: dates.find((d) => d > date) ?? null,
  };
}

/** The day's planned totals against the targets, with the day tolerances (#11). */
export function dayCheck(day: DayPlan, targets: DailyTargets): DayCheck {
  return checkDay(day.totals, targets);
}

/** ISO 8601 week number of a YYYY-MM-DD date. */
export function isoWeek(date: string): number {
  const d = new Date(`${date}T00:00:00Z`);
  const weekday = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - weekday + 3);
  const firstThursday = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  const firstWeekday = (firstThursday.getUTCDay() + 6) % 7;
  firstThursday.setUTCDate(firstThursday.getUTCDate() - firstWeekday + 3);
  return 1 + Math.round((d.getTime() - firstThursday.getTime()) / (7 * 86_400_000));
}

/** A YYYY-MM-DD date as a Date at noon UTC, for formatting without time-zone shifts. */
export function dateOf(date: string): Date {
  return new Date(`${date}T12:00:00Z`);
}
