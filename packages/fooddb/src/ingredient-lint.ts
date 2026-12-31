import type { Food } from "./food";
import type { Allergen, Ingredient } from "./ingredient";

export type LintRule =
  | "unknown-food"
  | "not-food"
  | "archived"
  | "no-data"
  | "as-bought"
  | "cooked"
  | "thl-vegan"
  | "thl-vegetarian"
  | "energy"
  | "nutrient-basis"
  | "tiny-macro";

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
/** Fineli process codes (process_EN.csv) for heat-cooked foods (R10). */
export const COOKED_PROCESS_CODES = ["BAK", "BOIL", "BOILDR", "FRIE", "GRIL", "ROAS"];
const VEGETARIAN_FLAGS = ["VEGAN", "LACOVEGE", "LACVEGE"];
/** THL's "free of" flag for each allergen it flags. */
const FREE_FLAG: Partial<Record<Allergen, string>> = {
  milk: "MILKFREE",
  eggs: "EGGFREE",
  gluten: "GLUTFREE",
  soy: "SOYAFREE",
};
const ENERGY_TOLERANCE = 0.02;
/** The smallest non-zero macro, in g per gram, that core's day solver is tested with (#65). */
const MIN_MACRO_PER_G = 0.0001;

/**
 * Checks the catalog against Fineli (F4, F7b, F8, F12, R10): every rule in #8 and #10, and that
 * a food with an inedible part states its nutrient basis (#15) and no macro is tiny (#65).
 * Returns every issue found; an empty list means the catalog passes. `fineliKcal` is Fineli's own
 * energy per id.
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

    if (food.ediblePct < 100 && !ing.nutrientBasis) {
      fail(
        "nutrient-basis",
        `${label} is ${String(food.ediblePct)}% edible; give nutrientBasis (asWeighed or edible)`,
      );
    }
    if (food.ediblePct === 100 && ing.nutrientBasis) {
      fail("nutrient-basis", `${label} is fully edible; nutrientBasis does not apply`);
    }

    if (COOKED_PROCESS_CODES.includes(food.process) && !ing.allowDish) {
      fail("cooked", `${label} is cooked (${food.process}); weights must be raw (R10)`);
    }

    if (flags.size > 0) {
      if (ing.vegan && !flags.has("VEGAN"))
        fail("thl-vegan", `tagged vegan, THL has no VEGAN flag`);
      if (ing.vegetarian && !VEGETARIAN_FLAGS.some((f) => flags.has(f))) {
        fail("thl-vegetarian", `tagged vegetarian, THL has none of ${VEGETARIAN_FLAGS.join(", ")}`);
      }
    }

    if (food.per100g) {
      const per = ing.nutrientBasis === "asWeighed" ? food.ediblePct : 100;
      for (const macro of ["proteinG", "fatG", "carbG"] as const) {
        const perG = food.per100g[macro] / per;
        if (perG > 0 && perG < MIN_MACRO_PER_G) {
          fail("tiny-macro", `${label}: ${macro} is ${String(perG)} g per gram; use 0 or ≥ 0.0001`);
        }
      }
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
 * Tags the lint does not fail, for a person to check by hand: an allergen not tagged where THL
 * has no "free of" flag; an allergen tagged where THL flags it free (over-tagging is the safe
 * direction); vegan or vegetarian not tagged where THL says it is; and a diet tag on a food
 * THL gives no flags at all.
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
      if (ing.allergens.includes(allergen) && flags.has(free)) {
        note(`tagged ${allergen}, but THL flags ${free}`);
      }
    }
    if (flags.size === 0) {
      if (ing.vegan) note("tagged vegan; THL has no diet flags for this food");
      if (ing.vegetarian) note("tagged vegetarian; THL has no diet flags for this food");
    }
    if (!ing.vegan && flags.has("VEGAN")) note("not tagged vegan, but THL flags VEGAN");
    if (!ing.vegetarian && VEGETARIAN_FLAGS.some((f) => flags.has(f))) {
      note("not tagged vegetarian, but THL flags it vegetarian");
    }
  }
  return notes;
}

/** The review report as Markdown, grouped by ingredient, in catalog order. */
export function renderReview(catalog: Ingredient[], foods: Food[]): string {
  const byId = new Map(foods.map((f) => [f.id, f]));
  const notes = reviewNotes(catalog, foods);
  const lines = [
    "# Ingredient tags to review",
    "",
    "Generated by `pnpm --dir packages/fooddb ingredients:review`; do not edit by hand.",
    "",
    "THL does not confirm these tags, but the lint does not fail on them (#8, F8): a missing",
    "THL flag is not proof, and tagging an allergen THL flags as absent is the safe direction.",
    "Check each one by hand against the product.",
    "",
  ];
  if (notes.length === 0) lines.push("Nothing to review.", "");
  for (const ing of catalog) {
    const mine = notes.filter((n) => n.key === ing.key);
    if (mine.length === 0) continue;
    const food = byId.get(ing.fineliId);
    lines.push(
      `## ${ing.key} (Fineli ${String(ing.fineliId)}, ${food?.names.en ?? "unknown"})`,
      "",
    );
    for (const n of mine) lines.push(`- ${n.message}`);
    lines.push("");
  }
  return `${lines.join("\n").trimEnd()}\n`;
}
