import { type Recipe, RecipeSchema } from "@ruokarytmi/core";

/**
 * Validates the recipe files (R2, #10's schema): `files` maps each path to its parsed JSON. The
 * file name must be `<id>.json`. Returns the recipes sorted by id; throws one error listing every
 * file that fails.
 */
export function parseRecipeLibrary(files: Record<string, unknown>): Recipe[] {
  const problems: string[] = [];
  const recipes: Recipe[] = [];
  for (const [path, json] of Object.entries(files)) {
    const name = path.split("/").pop() ?? path;
    const result = RecipeSchema.safeParse(json);
    if (!result.success) {
      const issues = result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
      problems.push(`${name}: ${issues.join("; ")}`);
      continue;
    }
    if (name !== `${result.data.id}.json`) {
      problems.push(`${name}: file name must be ${result.data.id}.json`);
      continue;
    }
    recipes.push(result.data);
  }
  if (problems.length > 0) throw new Error(`invalid recipe files:\n${problems.join("\n")}`);
  return recipes.sort((a, b) => (a.id < b.id ? -1 : 1));
}

/** The curated library, `data/recipes/*.json`, bundled by Vite (F10) and validated. */
export function loadRecipeLibrary(): Recipe[] {
  return parseRecipeLibrary(
    import.meta.glob("../data/recipes/*.json", { eager: true, import: "default" }),
  );
}
