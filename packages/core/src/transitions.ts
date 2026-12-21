import type { GoalPercent } from "./energy";

export type TransitionStyle = "gradual" | "viaMaintenance";

/** The style offered first when the goal changes (E4). */
export const RECOMMENDED_TRANSITION: TransitionStyle = "gradual";

const STEP = 5;
const DEFAULT_MAINTENANCE_WEEKS = 2;

/** Weekly goals moving 5 points per week from `from` to `to`; `[to]` when they are equal. */
function gradual(from: GoalPercent, to: GoalPercent): GoalPercent[] {
  if (from === to) return [to];
  const direction = to > from ? STEP : -STEP;
  const weeks = Math.abs(to - from) / STEP;
  return Array.from({ length: weeks }, (_, i) => (from + direction * (i + 1)) as GoalPercent);
}

/**
 * Week-by-week goals for switching from one goal to another (E4): one entry per week, the
 * last equal to `to`.
 *
 * `gradual` moves 5 points per week. `viaMaintenance` applies only when `from` and `to` are on
 * opposite sides of 0: `maintenanceWeeks` weeks at 0, then `to`; otherwise it is `gradual`.
 * `maintenanceWeeks` is not validated: callers pass a whole number of weeks, 0 or more.
 */
export function transitionSchedule(
  from: GoalPercent,
  to: GoalPercent,
  style: TransitionStyle,
  maintenanceWeeks: number = DEFAULT_MAINTENANCE_WEEKS,
): GoalPercent[] {
  switch (style) {
    case "gradual":
      return gradual(from, to);
    case "viaMaintenance":
      if (from * to >= 0) return gradual(from, to);
      return [...Array.from({ length: maintenanceWeeks }, (): GoalPercent => 0), to];
  }
}

/**
 * Starting goal for the first transition, from how the user says they have been eating:
 * gaining → +5, losing → −5, maintaining or unknown → 0.
 */
export function previousPhaseToGoal(
  answer: "gaining" | "maintaining" | "losing" | "unknown",
): GoalPercent {
  switch (answer) {
    case "gaining":
      return 5;
    case "losing":
      return -5;
    case "maintaining":
    case "unknown":
      return 0;
  }
}
