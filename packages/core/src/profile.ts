import { z } from "zod";
import {
  ACTIVITY_FACTOR,
  type ActivityLevel,
  type FormulaSex,
  type GoalPercent,
  bmrKcal,
  targetKcal,
  tdeeKcal,
} from "./energy";

/**
 * A user's profile as entered in onboarding.
 *
 * `pregnantOrBreastfeeding` is sensitive and never leaves the browser (R8).
 */
export interface Profile {
  sex: FormulaSex;
  ageYears: number;
  heightCm: number;
  weightKg: number;
  activity: ActivityLevel;
  goal: GoalPercent;
  proteinGPerKg?: number;
  pregnantOrBreastfeeding: boolean;
}

const SEXES = ["male", "female", "average"] as const satisfies readonly FormulaSex[];
const ACTIVITIES = Object.keys(ACTIVITY_FACTOR) as [ActivityLevel, ...ActivityLevel[]];
const GOALS = [-10, -5, 0, 5, 10] as const satisfies readonly GoalPercent[];

/** Error keys are i18n keys: `profile.<field>.<range|integer|invalid>`, never English text. */
const key = (field: keyof Profile, kind: "range" | "integer" | "invalid") =>
  ({ error: `profile.${field}.${kind}` }) as const;

const numberIn = (field: keyof Profile, min: number, max: number) =>
  z.number(key(field, "invalid")).min(min, key(field, "range")).max(max, key(field, "range"));

/** Validates a profile against the E7 ranges before any formula runs. */
export const ProfileSchema: z.ZodType<Profile> = z.object({
  sex: z.enum(SEXES, key("sex", "invalid")),
  ageYears: z
    .number(key("ageYears", "invalid"))
    .int(key("ageYears", "integer"))
    .min(18, key("ageYears", "range"))
    .max(100, key("ageYears", "range")),
  heightCm: numberIn("heightCm", 130, 230),
  weightKg: numberIn("weightKg", 35, 250),
  activity: z.enum(ACTIVITIES, key("activity", "invalid")),
  goal: z.literal(GOALS, key("goal", "invalid")),
  proteinGPerKg: numberIn("proteinGPerKg", 1.6, 2.2).exactOptional(),
  pregnantOrBreastfeeding: z.boolean(key("pregnantOrBreastfeeding", "invalid")),
});

/** Lowest kcal target a deficit goal may give, by formula sex (E5). */
export const DEFICIT_FLOOR_KCAL = { female: 1200, male: 1500, average: 1350 } as const;

/**
 * Goals offered for a validated profile (E5, E6). Maintenance and surpluses are always offered;
 * a deficit only if its rounded target is at least the floor. Pregnant or breastfeeding:
 * maintenance only.
 */
export function allowedGoals(profile: Profile): GoalPercent[] {
  if (profile.pregnantOrBreastfeeding) return [0];
  const tdee = tdeeKcal(bmrKcal(profile), profile.activity);
  return GOALS.filter(
    (goal) => goal >= 0 || targetKcal(tdee, goal) >= DEFICIT_FLOOR_KCAL[profile.sex],
  );
}

/**
 * Who may use the planner and how (E6). Not an adult: blocked. Pregnant or breastfeeding:
 * maintenance only. Eating-disorder history or a medical condition: show the
 * talk-to-a-professional notice; the user may continue. Each flag follows its own input.
 *
 * These answers are sensitive and never leave the browser (R8).
 */
export function eligibility(a: {
  isAdult: boolean;
  pregnantOrBreastfeeding: boolean;
  edHistoryOrMedical: boolean;
}): { blocked: boolean; maintenanceOnly: boolean; showProfessionalNotice: boolean } {
  return {
    blocked: !a.isAdult,
    maintenanceOnly: a.pregnantOrBreastfeeding,
    showProfessionalNotice: a.edHistoryOrMedical,
  };
}

const DECIMAL_INPUT = /^(\d+)(?:[.,](\d*))?$/;

/**
 * Parses a number typed with a decimal comma or point: "79,6" and "79.6" → 79.6. Surrounding
 * spaces are ignored and a trailing separator is accepted ("79," → 79), so a value being typed
 * stays valid. Anything else (signs, letters, more than one separator) → null.
 */
export function parseDecimalInput(text: string): number | null {
  const match = DECIMAL_INPUT.exec(text.trim());
  if (!match) return null;
  const [, whole, fraction] = match;
  return Number(`${whole ?? ""}.${fraction ?? ""}`);
}
