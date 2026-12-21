import type { Food } from "./food";
import type { Allergen, Ingredient } from "./ingredient";

export type LintRule =
  | "unknown-food"
  | "not-food"
  | "archived"
  | "no-data"
  | "as-bought"
  | "thl-vegan"
  | "thl-vegetarian"
  | "thl-allergen"
  | "energy";

export interface LintIssue {
  key: string;
  rule: LintRule;
  message: string;
}

/** A tag THL neither confirms nor contradicts, for a person to check by hand. */
export interface ReviewNote {
  key: string;
  message: string;
}

const PEELED_MARKERS = ["WITHOUT SKIN", "WITHOUT SHELL", "KUORITTU", "KUORETON"];
const VEGETARIAN_FLAGS = ["VEGAN", "LACOVEGE", "LACVEGE"];
/** THL's "free of" flag for each allergen it flags. */
const FREE_FLAG: Partial<Record<Allergen, string>> = {
  milk: "MILKFREE",
  eggs: "EGGFREE",
  gluten: "GLUTFREE",
  soy: "SOYAFREE",
};
const ENERGY_TOLERANCE = 0.02;

/**
 * Checks the catalog against Fineli (F4, F7b, F8, F12): every rule in #8. Returns every issue
 * found; an empty list means the catalog passes. `fineliKcal` is Fineli's own energy per id.
 */
export function lintCatalog(
  catalog: Ingredient[],
  foods: Food[],
  fineliKcal: Record<string, number>,
): LintIssue[] {
  const byId = new Map(foods.map((f) => [f.id, f]));
  const issues: LintIssue[] = [];
  for (const ing of catalog) {
    const fail = (rule: LintRule, message: string) => issues.push({ key: ing.key, rule, message });
    const food = byId.get(ing.fineliId);
    if (!food) {
      fail("unknown-food", `Fineli id ${String(ing.fineliId)} does not exist`);
      continue;
    }
    const label = `${String(food.id)} ${food.names.en}`;
    const flags = new Set(food.specdiet);

    if (food.type !== "FOOD" && !ing.allowDish) {
      fail("not-food", `${label} is a ${food.type}; give allowDish to use it`);
    }
    if (food.names.fi.startsWith("(ARC)")) fail("archived", `${label} is an (ARC) entry`);
    if (!food.per100g && !ing.staple) {
      fail("no-data", `${label} has no nutrient data; only a staple may use it`);
    }
    const names = [food.names.fi, food.names.sv, food.names.en].join(" | ").toUpperCase();
    const marker = PEELED_MARKERS.find((m) => names.includes(m));
    if (marker && !ing.allowPeeled) {
      fail("as-bought", `${label} is peeled or shelled ("${marker}"); give allowPeeled`);
    }

    if (ing.vegan && !flags.has("VEGAN")) fail("thl-vegan", `tagged vegan, THL has no VEGAN flag`);
    if (ing.vegetarian && !VEGETARIAN_FLAGS.some((f) => flags.has(f))) {
      fail("thl-vegetarian", `tagged vegetarian, THL has none of ${VEGETARIAN_FLAGS.join(", ")}`);
    }
    for (const allergen of ing.allergens) {
      const free = FREE_FLAG[allergen];
      if (free && flags.has(free)) fail("thl-allergen", `tagged ${allergen}, THL flags ${free}`);
    }

    if (food.per100g) {
      const ref = fineliKcal[String(food.id)];
      const kcal = food.per100g.kcal;
      if (ref === undefined) {
        if (!ing.energyNote) fail("energy", `${label} has no Fineli energy to compare`);
      } else if (Math.abs(kcal - ref) > ENERGY_TOLERANCE * ref && !ing.energyNote) {
        const pct = (((kcal - ref) / ref) * 100).toFixed(1);
        fail(
          "energy",
          `${label}: EU-factor ${String(kcal)} kcal vs Fineli ${String(ref)} kcal (${pct}%); give energyNote`,
        );
      }
    }
  }
  return issues;
}

/**
 * Tags the lint cannot fail, because a missing THL flag is not proof: an allergen not tagged
 * where THL has no "free of" flag, and vegan or vegetarian not tagged where THL says it is.
 */
export function reviewNotes(catalog: Ingredient[], foods: Food[]): ReviewNote[] {
  const byId = new Map(foods.map((f) => [f.id, f]));
  const notes: ReviewNote[] = [];
  for (const ing of catalog) {
    const food = byId.get(ing.fineliId);
    if (!food) continue;
    const flags = new Set(food.specdiet);
    const note = (message: string) => notes.push({ key: ing.key, message });
    for (const [allergen, free] of Object.entries(FREE_FLAG) as [Allergen, string][]) {
      if (!ing.allergens.includes(allergen) && !flags.has(free)) {
        note(`not tagged ${allergen}, but THL does not flag ${free}`);
      }
    }
    if (!ing.vegan && flags.has("VEGAN")) note("not tagged vegan, but THL flags VEGAN");
    if (!ing.vegetarian && VEGETARIAN_FLAGS.some((f) => flags.has(f))) {
      note("not tagged vegetarian, but THL flags it vegetarian");
    }
  }
  return notes;
}
