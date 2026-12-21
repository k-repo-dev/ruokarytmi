/** Sex used by the BMR formula; `average` is the midpoint of the male and female constants. */
export type FormulaSex = "male" | "female" | "average";

const SEX_CONSTANT: Readonly<Record<FormulaSex, number>> = {
  male: 5,
  female: -161,
  average: -78,
};

/**
 * Resting energy (Mifflin-St Jeor), in kcal/day, at full precision.
 *
 * Does not validate its input: callers validate the profile first (#4).
 */
export function bmrKcal(p: {
  sex: FormulaSex;
  ageYears: number;
  weightKg: number;
  heightCm: number;
}): number {
  return 10 * p.weightKg + 6.25 * p.heightCm - 5 * p.ageYears + SEX_CONSTANT[p.sex];
}

export type ActivityLevel = "sedentary" | "light" | "moderate" | "active" | "veryActive";

/** Multiplier from resting energy to daily energy use, per activity level. */
export const ACTIVITY_FACTOR: Readonly<Record<ActivityLevel, number>> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  veryActive: 1.9,
};

/**
 * Daily energy use, in kcal/day, at full precision.
 *
 * Does not validate its input: callers validate the profile first (#4).
 */
export function tdeeKcal(bmr: number, activity: ActivityLevel): number {
  return bmr * ACTIVITY_FACTOR[activity];
}
