import type { Profile } from "@ruokarytmi/core";
import { describe, expect, test } from "vitest";
import {
  checkGoal,
  EMPTY_GOAL,
  estimate,
  goalAvailability,
  goalPercent,
  goalSchedule,
  transitionMatters,
} from "./goal";

const caseA: Profile = {
  sex: "male",
  ageYears: 30,
  heightCm: 180,
  weightKg: 80,
  activity: "moderate",
  goal: 0,
  pregnantOrBreastfeeding: false,
};
const caseD: Profile = {
  sex: "female",
  ageYears: 75,
  heightCm: 155,
  weightKg: 50,
  activity: "sedentary",
  goal: 0,
  pregnantOrBreastfeeding: false,
};

describe("goalPercent (E3)", () => {
  test.each([
    ["lose", "comfortable", -5],
    ["lose", "faster", -10],
    ["gain", "comfortable", 5],
    ["gain", "faster", 10],
    ["maintain", "faster", 0],
    ["unsure", "comfortable", 0],
  ] as const)("%s, %s → %i", (direction, pace, goal) => {
    expect(goalPercent(direction, pace)).toBe(goal);
  });
});

describe("goalAvailability (E5, E6)", () => {
  test("case A: everything is offered", () => {
    const a = goalAvailability(caseA);
    expect(Object.values(a.direction).every((r) => r === null)).toBe(true);
    expect(Object.values(a.pace).every((r) => r === null)).toBe(true);
  });

  test("case D: both deficits fall below the floor, with the floor as the reason", () => {
    const floor = { key: "onboarding.goal.floorReason", values: { kcal: 1200 } };
    expect(goalAvailability(caseD)).toEqual({
      direction: { lose: floor, gain: null, maintain: null, unsure: null },
      pace: { comfortable: floor, faster: floor },
    });
  });

  test("pregnant or breastfeeding: only maintenance", () => {
    const pregnant = { key: "onboarding.goal.pregnantReason" };
    const a = goalAvailability({ ...caseA, pregnantOrBreastfeeding: true });
    expect(a.direction).toEqual({ lose: pregnant, gain: pregnant, maintain: null, unsure: null });
  });

  test("only the faster deficit below the floor: losing stays, faster is unavailable", () => {
    // average, 60 y, 60 kg, 165 cm, sedentary: −10% gives exactly the 1,350 floor; at 58 kg it's below.
    const p: Profile = {
      ...caseA,
      sex: "average",
      ageYears: 60,
      weightKg: 58,
      heightCm: 165,
      activity: "sedentary",
    };
    const a = goalAvailability(p);
    expect(a.direction.lose).toBeNull();
    expect(a.pace.comfortable).toBeNull();
    expect(a.pace.faster).toEqual({ key: "onboarding.goal.floorReason", values: { kcal: 1350 } });
  });
});

describe("checkGoal", () => {
  test("needs a goal and the recent-eating answer", () => {
    expect(checkGoal(EMPTY_GOAL, caseA)).toBe("onboarding.goal.unanswered");
    expect(checkGoal({ ...EMPTY_GOAL, direction: "lose" }, caseA)).toBe(
      "onboarding.goal.unanswered",
    );
    expect(
      checkGoal({ ...EMPTY_GOAL, direction: "lose", recent: "maintaining" }, caseA),
    ).toBeNull();
  });

  test("an unavailable goal can't be kept", () => {
    expect(checkGoal({ ...EMPTY_GOAL, direction: "lose", recent: "unknown" }, caseD)).toBe(
      "onboarding.goal.unavailable",
    );
    expect(
      checkGoal({ ...EMPTY_GOAL, direction: "maintain", recent: "unknown" }, caseD),
    ).toBeNull();
  });
});

describe("goalSchedule and transitionMatters (E4)", () => {
  test("from maintenance to −5: one week, the style doesn't matter", () => {
    const c = { ...EMPTY_GOAL, direction: "lose", recent: "maintaining" } as const;
    expect(goalSchedule(c)).toEqual([-5]);
    expect(transitionMatters(c)).toBe(false);
  });

  test("from gaining to −10: gradual steps, or maintenance first", () => {
    const c = { ...EMPTY_GOAL, direction: "lose", pace: "faster", recent: "gaining" } as const;
    expect(goalSchedule(c)).toEqual([0, -5, -10]);
    expect(goalSchedule({ ...c, style: "viaMaintenance" })).toEqual([0, 0, -10]);
    expect(transitionMatters(c)).toBe(true);
  });

  test("no schedule until both answers are given", () => {
    expect(goalSchedule({ ...EMPTY_GOAL, direction: "gain" })).toBeNull();
  });
});

describe("estimate (D4, E9)", () => {
  test("case A at −5% matches the mockup: 1,780 / 2,759 / 2,620, 176 / 73 / 315 g", () => {
    const e = estimate(caseA, -5);
    expect(Math.round(e.bmrKcal)).toBe(1780);
    expect(e.activityFactor).toBe(1.55);
    expect(Math.round(e.tdeeKcal)).toBe(2759);
    expect(e.targetKcal).toBe(2620);
    expect(e.proteinGPerKg).toBe(2.2);
    expect(e.macros).toEqual({ proteinG: 176, fatG: 73, carbG: 315 });
  });

  test("protein per kg follows the goal: 1.8 at maintenance, 1.6 in a surplus", () => {
    expect(estimate(caseA, 0).proteinGPerKg).toBe(1.8);
    expect(estimate(caseA, 10).proteinGPerKg).toBe(1.6);
  });
});
