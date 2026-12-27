import { type GoalPercent, recipeTags } from "@ruokarytmi/core";
import { nutritionLookup } from "@ruokarytmi/fooddb";
import { describe, expect, test } from "vitest";
import { EMPTY_FOOD, foodOf } from "../onboarding/food";
import { choiceOf } from "../onboarding/goal";
import { planFirstWeek, weekTargets } from "../plan";
import { SAMPLES } from "../storage/storage.fixtures";
import { setFixed } from "../today/actions";
import { libraryRecipes } from "../today/data";
import {
  profileDraft,
  replanned,
  type UserRecords,
  withFood,
  withGoal,
  withProfile,
} from "./change";

const now: UserRecords = {
  profile: {
    ...SAMPLES.profile,
    profile: { ...SAMPLES.profile.profile, sex: "male", heightCm: 180, weightKg: 80.123, goal: -5 },
  },
  settings: {
    slots: ["breakfast", "lunch", "dinner", "snack"],
    exclusions: { allergens: [], diet: "omnivore" },
    batchCooking: false,
    transitionStyle: "gradual",
  },
  phase: { goal: -5, schedule: [-5], weekIndex: 0 },
};
const draft = profileDraft(now.profile, "fi");
const edit = (body: object, eligibility: object = {}) => ({
  ...draft,
  body: { ...draft.body, ...body },
  eligibility: { ...draft.eligibility, ...eligibility },
});

describe("withProfile", () => {
  test("shows the weight as typed and keeps its precision when it isn't edited", () => {
    expect(draft.body.weight).toBe("80,12");
    expect(withProfile(now, draft, "fi")).toEqual(now);
    // The language was switched while the form was open.
    expect(withProfile(now, draft, "en")).toEqual(now);
    expect(withProfile(now, edit({ weight: "79,6" }), "fi")?.profile.profile.weightKg).toBe(79.6);
  });

  test("an invalid profile gives null", () => {
    expect(withProfile(now, edit({ age: "17" }), "fi")).toBeNull();
    expect(withProfile(now, edit({ height: "" }), "fi")).toBeNull();
  });

  test("a protein setting is kept", () => {
    const custom = { ...now.profile.profile, proteinGPerKg: 2 };
    const records = { ...now, profile: { ...now.profile, profile: custom } };
    expect(withProfile(records, edit({ age: "40" }), "fi")?.profile.profile.proteinGPerKg).toBe(2);
  });

  test("pregnancy sets the goal to maintenance, also after it is turned off again", () => {
    const on = withProfile(now, edit({}, { pregnantOrBreastfeeding: true }), "fi");
    expect(on?.phase).toEqual({ goal: 0, schedule: [0], weekIndex: 0 });
    expect(on?.profile.profile).toMatchObject({ goal: 0, pregnantOrBreastfeeding: true });
    if (!on) throw new Error("not valid");
    expect(withProfile(on, draft, "fi")?.phase.goal).toBe(0);
  });
});

describe("withGoal", () => {
  test.each<[GoalPercent, "gradual" | "viaMaintenance", GoalPercent[]]>([
    [10, "gradual", [0, 5, 10]],
    [10, "viaMaintenance", [0, 0, 10]],
    [-10, "gradual", [-10]],
  ])("from −5 to %d %s is %j", (goal, style, schedule) => {
    const next = withGoal(now, choiceOf(goal, style));
    expect(next?.phase).toEqual({ goal, schedule, weekIndex: 0 });
    expect(next?.profile.profile.goal).toBe(goal);
    expect(next?.settings.transitionStyle).toBe(style);
  });

  test("starts from this week's goal, not the final one, and keeps the last update", () => {
    const lastUpdate = { date: "2026-12-28", recomputed: true };
    const phase = { goal: 10 as const, schedule: [0, 5, 10] as GoalPercent[], weekIndex: 1 };
    const next = withGoal({ ...now, phase: { ...phase, lastUpdate } }, choiceOf(-5, "gradual"));
    expect(next?.phase).toEqual({ goal: -5, schedule: [0, -5], weekIndex: 0, lastUpdate });
  });

  test("the same goal and style change nothing, also midway", () => {
    const midway = {
      ...now,
      phase: { goal: 5 as const, schedule: [0, 5] as GoalPercent[], weekIndex: 0 },
    };
    expect(withGoal(midway, choiceOf(5, "gradual"))).toBe(midway);
  });
});

test("foodOf and withFood give the settings back", () => {
  for (const settings of [now.settings, SAMPLES.settings]) {
    expect(withFood({ ...now, settings }, foodOf(settings)).settings).toEqual(settings);
  }
});

describe("replanned", () => {
  const record = planFirstWeek({
    ...now,
    startDate: "2026-12-26",
    seed: 7,
    recipes: libraryRecipes(),
    lookup: nutritionLookup,
  });
  const input = {
    plans: [record],
    today: "2026-12-28",
    seed: 8,
    recipes: libraryRecipes(),
    keptRecipes: libraryRecipes(),
    lookup: nutritionLookup,
  };

  test("nothing when the plan's input is the same, or no plan has days left", () => {
    expect(replanned(now, now, input)).toEqual([]);
    const medical = withProfile(now, edit({}, { edHistoryOrMedical: true }), "fi") ?? now;
    expect(replanned(now, medical, input)).toEqual([]);
    const heavier = withProfile(now, edit({ weight: "95" }), "fi") ?? now;
    expect(replanned(now, heavier, { ...input, today: "2027-01-02" })).toEqual([]);
  });

  test("a new weight re-plans from today to the new targets", () => {
    const next = withProfile(now, edit({ weight: "95" }), "fi") ?? now;
    const targets = weekTargets(next.profile, next.phase);
    const [plan] = replanned(now, next, input);
    expect(plan?.plan.days.slice(0, 2)).toEqual(record.plan.days.slice(0, 2));
    for (const day of plan?.plan.days.slice(2) ?? []) {
      expect(day.status.kind).toBe("onTarget");
      expect(Math.abs(day.totals.kcal - (targets?.kcal ?? 0))).toBeLessThanOrEqual(
        0.05 * (targets?.kcal ?? 0),
      );
    }
  });

  test("a new allergy leaves no uneaten meal with it, locked or not, in any plan", () => {
    const milky = record.plan.days.slice(2).flatMap((d) =>
      d.meals.flatMap((m, i) => {
        const recipe = libraryRecipes().find((r) => r.id === m.recipeId);
        const has = recipe && recipeTags(recipe, nutritionLookup).allergens.includes("milk");
        return has ? [{ date: d.date, i }] : [];
      }),
    );
    expect(milky.length).toBeGreaterThan(0);
    const locked = milky.reduce((r, m) => setFixed(r, m.date, "locked", m.i, true), record);
    const next = withFood(now, { ...EMPTY_FOOD, allergens: ["milk"] });
    const later = { ...record, weekStart: "2026-12-27" };
    const plans = replanned(now, next, { ...input, plans: [locked, later] });
    expect(plans).toHaveLength(2);
    for (const day of plans.flatMap((p) => p.plan.days.slice(2))) {
      for (const m of day.meals) {
        const recipe = libraryRecipes().find((r) => r.id === m.recipeId);
        expect(recipe && recipeTags(recipe, nutritionLookup).allergens).not.toContain("milk");
      }
    }
    expect(plans[0]?.fixed[milky[0]?.date ?? ""]?.locked).toEqual([]);
  });
});
