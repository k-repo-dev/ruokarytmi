import type { StoreRecords } from "./records";

/** One valid record per store, for tests. */
export const SAMPLES: { [S in keyof StoreRecords]: StoreRecords[S] } = {
  profile: {
    profile: {
      sex: "female",
      ageYears: 34,
      heightCm: 168,
      weightKg: 79.6,
      activity: "light",
      goal: -10,
      pregnantOrBreastfeeding: false,
    },
    eligibility: { isAdult: true, pregnantOrBreastfeeding: false, edHistoryOrMedical: false },
  },
  settings: {
    slots: ["breakfast", "lunch", "dinner", "snack"],
    exclusions: { allergens: ["milk"], diet: "vegetarian" },
    batchCooking: true,
    transitionStyle: "gradual",
  },
  phase: { goal: -10, schedule: [-5, -10], weekIndex: 1 },
  plans: {
    weekStart: "2026-12-28",
    plan: {
      days: [
        {
          date: "2026-12-28",
          meals: [
            {
              slot: "breakfast",
              recipeId: "overnight-oats",
              pieces: { eggs: 2 },
              grams: { "oat-flakes": 80 },
            },
            {
              slot: "dinner",
              recipeId: "lentil-soup",
              pieces: {},
              grams: { lentils: 120 },
              batchWith: "2026-12-29",
            },
          ],
          totals: { kcal: 1620, proteinG: 98, fatG: 48, carbG: 190 },
          status: { kind: "gap", kcalDiffPct: -8.2, proteinDiffG: -14 },
        },
      ],
      emptySlots: ["snack"],
    },
    fixed: { "2026-12-28": { locked: [1], eaten: [0] } },
  },
  weighIns: { date: "2026-12-27", kg: 79.6 },
  shoppingTicks: { from: "2026-12-28", to: "2027-01-03", itemKey: "oat-flakes" },
  savedRecipes: {
    id: "overnight-oats",
    slots: ["breakfast"],
    names: { fi: "Yökaura", sv: "Overnight oats", en: "Overnight oats" },
    steps: { fi: ["Sekoita."], sv: ["Blanda."], en: ["Mix."] },
    reviewed: { fi: false, sv: false, en: true },
    ingredients: [
      { key: "oat-flakes", role: "carb", minG: 50, baseG: 80, maxG: 120 },
      { key: "eggs", role: "fixed", pieces: [2, 3] },
      { key: "salt", role: "toTaste" },
    ],
    source: "generated",
  },
};
