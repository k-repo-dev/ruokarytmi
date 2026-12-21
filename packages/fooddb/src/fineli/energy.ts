/** Grams per 100 g of the components that carry energy, as named in Fineli. */
export interface EnergyComponents {
  proteinG: number;
  availableCarbG: number;
  fatG: number;
  fibreG: number;
  alcoholG: number;
  organicAcidsG: number;
  polyolsG: number;
}

/** EU energy factors, kcal per gram (Regulation (EU) No 1169/2011, Annex XIV). */
export const EU_KCAL_PER_G = {
  proteinG: 4,
  availableCarbG: 4,
  fatG: 9,
  fibreG: 2,
  alcoholG: 7,
  organicAcidsG: 3,
  polyolsG: 2.4,
} as const satisfies Record<keyof EnergyComponents, number>;

/** kcal per 100 g from the full EU factor set (F5), unrounded. */
export function euKcal(c: EnergyComponents): number {
  return (Object.keys(EU_KCAL_PER_G) as (keyof EnergyComponents)[]).reduce(
    (sum, k) => sum + c[k] * EU_KCAL_PER_G[k],
    0,
  );
}
