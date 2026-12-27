import {
  type ActivityLevel,
  bmrKcal,
  type DailyTargets,
  type Diet,
  type Exclusions,
  type FormulaSex,
  type GoalPercent,
  macroTargets,
  type MealSlot,
  type NutritionLookup,
  planWeek,
  type Recipe,
  targetKcal,
  tdeeKcal,
} from "@ruokarytmi/core";

/** A reference profile from #2's cases A–F (E11). */
export interface GateCase {
  name: string;
  sex: FormulaSex;
  ageYears: number;
  weightKg: number;
  heightCm: number;
  activity: ActivityLevel;
  goal: GoalPercent;
}

/**
 * Cases A–F. Case D is at maintenance: its −10% (1,010 kcal) is below the 1,200 kcal floor, so
 * the app never plans it (E5, decided 25 Dec).
 */
export const GATE_CASES: GateCase[] = [
  {
    name: "A",
    sex: "male",
    ageYears: 30,
    weightKg: 80,
    heightCm: 180,
    activity: "moderate",
    goal: -5,
  },
  {
    name: "B",
    sex: "female",
    ageYears: 25,
    weightKg: 62,
    heightCm: 168,
    activity: "light",
    goal: 5,
  },
  {
    name: "C",
    sex: "average",
    ageYears: 40,
    weightKg: 75,
    heightCm: 172,
    activity: "active",
    goal: 0,
  },
  {
    name: "D",
    sex: "female",
    ageYears: 75,
    weightKg: 50,
    heightCm: 155,
    activity: "sedentary",
    goal: 0,
  },
  {
    name: "E",
    sex: "male",
    ageYears: 22,
    weightKg: 70,
    heightCm: 185,
    activity: "veryActive",
    goal: 10,
  },
  {
    name: "F",
    sex: "male",
    ageYears: 35,
    weightKg: 130,
    heightCm: 180,
    activity: "light",
    goal: -10,
  },
];
export const GATE_DIETS: Diet[] = ["omnivore", "vegetarian", "vegan"];
export const GATE_SEEDS = [1, 2, 3, 4, 5];
export const GATE_SLOTS: MealSlot[] = ["breakfast", "lunch", "snack", "dinner"];
/** The share of planned days that must be on target. */
export const GATE_MIN_ON_TARGET = 0.9;

/** The daily targets of a case, with the default protein for its goal (E9). */
export function caseTargets(c: GateCase): DailyTargets {
  const kcal = targetKcal(tdeeKcal(bmrKcal(c), c.activity), c.goal);
  const macros = macroTargets({ kcal, weightKg: c.weightKg, heightCm: c.heightCm, goal: c.goal });
  if (!macros.ok) throw new Error(`case ${c.name}: ${macros.reason}`);
  return { kcal, ...macros.targets };
}

export interface GateRow {
  caseName: string;
  diet: Diet;
  targets: DailyTargets;
  /** On-target days out of 7 per seed, in `GATE_SEEDS` order. */
  onTarget: number[];
}

/** On-target days per seed for a case (4 slots, no batch cooking). */
function gateRow(
  c: GateCase,
  exclusions: Exclusions,
  recipes: Recipe[],
  lookup: NutritionLookup,
): GateRow {
  const targets = caseTargets(c);
  return {
    caseName: c.name,
    diet: exclusions.diet,
    targets,
    onTarget: GATE_SEEDS.map(
      (seed) =>
        planWeek({
          targets,
          slots: GATE_SLOTS,
          recipes,
          exclusions,
          batchCooking: false,
          seed,
          startDate: "2027-01-04",
          lookup,
        }).days.filter((d) => d.status.kind === "onTarget").length,
    ),
  };
}

/** Plans a week per case, diet and seed, with no exclusions besides the diet. */
export function runQualityGate(recipes: Recipe[], lookup: NutritionLookup): GateRow[] {
  return GATE_CASES.flatMap((c) =>
    GATE_DIETS.map((diet) => gateRow(c, { allergens: [], diet }, recipes, lookup)),
  );
}

/** Plans case A's weeks with `exclusions`, such as a diet without one allergen (#57). */
export function runExclusionGate(
  exclusions: Exclusions,
  recipes: Recipe[],
  lookup: NutritionLookup,
): GateRow {
  const [caseA] = GATE_CASES;
  if (!caseA) throw new Error("no cases");
  return gateRow(caseA, exclusions, recipes, lookup);
}

/** The share of all planned days that are on target. */
export function onTargetShare(rows: GateRow[]): number {
  const on = rows.reduce((n, r) => n + r.onTarget.reduce((a, b) => a + b, 0), 0);
  const all = rows.reduce((n, r) => n + r.onTarget.length * 7, 0);
  return all === 0 ? 0 : on / all;
}
