import { z } from "zod";
import { ACTIVITY_FACTOR, type ActivityLevel, type FormulaSex, type GoalPercent } from "./energy";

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
