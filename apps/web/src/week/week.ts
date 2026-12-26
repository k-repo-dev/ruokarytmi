import { DAY_TOLERANCE, type DayPlan, type DayStatus } from "@ruokarytmi/core";
import type { PlanRecord } from "../storage";

/** The day chosen on the phone: the given date when the plan has it, else the first day. */
export function chosenDay(record: PlanRecord, date: string): DayPlan | undefined {
  return record.plan.days.find((d) => d.date === date) ?? record.plan.days[0];
}

/** What a gap day misses by: only the parts outside the day tolerances (D9). */
export function gapParts(
  status: DayStatus,
): { kcalDiffPct: number | null; proteinDiffG: number | null } | null {
  if (status.kind !== "gap") return null;
  const kcalOff = Math.abs(status.kcalDiffPct) > DAY_TOLERANCE.kcalShare * 100;
  const proteinOff = Math.abs(status.proteinDiffG) > DAY_TOLERANCE.proteinG;
  const both = kcalOff === proteinOff;
  return {
    kcalDiffPct: kcalOff || both ? status.kcalDiffPct : null,
    proteinDiffG: proteinOff || both ? status.proteinDiffG : null,
  };
}

/** Which half of a batch-cooked pair a meal is: 1 cooks, 2 eats the leftovers (P9). */
export function batchPart(day: DayPlan, batchWith: string | undefined): 1 | 2 | null {
  if (batchWith === undefined) return null;
  return batchWith > day.date ? 1 : 2;
}
