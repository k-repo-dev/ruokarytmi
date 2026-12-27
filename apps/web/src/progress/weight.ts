import { parseDecimalInput, type Profile, ProfileSchema } from "@ruokarytmi/core";

/** A typed weight in kg, or its i18n error key. The profile's own weight rule applies (E7). */
export function parseWeight(
  text: string,
  profile: Profile,
): { ok: true; kg: number } | { ok: false; error: string } {
  const result = ProfileSchema.safeParse({ ...profile, weightKg: parseDecimalInput(text) });
  if (result.success) return { ok: true, kg: result.data.weightKg };
  return { ok: false, error: result.error.issues[0]?.message ?? "profile.weightKg.invalid" };
}

/** A weight as the user would type it, with the language's decimal separator: 79,6 in Finnish. */
export function weightText(kg: number, language: string): string {
  return new Intl.NumberFormat(language, { maximumFractionDigits: 2, useGrouping: false }).format(
    kg,
  );
}
