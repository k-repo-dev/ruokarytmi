import type { Exclusions } from "@ruokarytmi/core";
import { fitsExclusions, type Ingredient } from "@ruokarytmi/fooddb";

/** How many ingredients of each role one request offers; every to-taste one is always offered. */
const OFFERED = { protein: 5, carb: 5, fat: 3, fixed: 6, pieces: 1 } as const;
/** Proteins already planned are left out while at least this many others remain. */
export const MIN_PROTEINS = 3;

/** `count` random items of the list. */
export function sample<T>(list: readonly T[], count: number, rng: () => number): T[] {
  const rest = [...list];
  const out: T[] = [];
  while (out.length < count && rest.length > 0) {
    out.push(...rest.splice(Math.floor(rng() * rest.length), 1));
  }
  return out;
}

/**
 * The ingredients one request allows: a random part of those that fit the exclusions, so that the
 * model doesn't repeat itself, without the main proteins the week already has.
 */
export function offeredIngredients(
  catalog: Ingredient[],
  exclusions: Exclusions,
  plannedProteins: ReadonlySet<string>,
  rng: () => number,
): string[] {
  const usable = catalog.filter((i) => fitsExclusions(i, exclusions));
  const withRole = (role: Ingredient["role"]) =>
    usable.filter((i) => i.role === role).map((i) => i.key);
  const proteins = withRole("protein");
  const others = proteins.filter((key) => !plannedProteins.has(key));
  return [
    ...sample(others.length >= MIN_PROTEINS ? others : proteins, OFFERED.protein, rng),
    ...sample(withRole("carb"), OFFERED.carb, rng),
    ...sample(withRole("fat"), OFFERED.fat, rng),
    ...sample(withRole("fixed"), OFFERED.fixed, rng),
    ...sample(withRole("pieces"), OFFERED.pieces, rng),
    ...withRole("toTaste"),
  ];
}
