import type { GoalPercent } from "./energy";

export type TransitionStyle = "gradual" | "viaMaintenance";

/** The style offered first when the goal changes (E4). */
export const RECOMMENDED_TRANSITION: TransitionStyle = "gradual";

const STEP = 5;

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
 */
export function transitionSchedule(
  from: GoalPercent,
  to: GoalPercent,
  style: TransitionStyle,
): GoalPercent[] {
  switch (style) {
    case "gradual":
      return gradual(from, to);
    case "viaMaintenance":
      return gradual(from, to);
  }
}
