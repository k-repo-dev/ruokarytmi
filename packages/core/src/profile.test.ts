import { describe, expect, test } from "vitest";
import { type Profile, ProfileSchema } from "./profile";

const valid: Profile = {
  sex: "female",
  ageYears: 30,
  heightCm: 168,
  weightKg: 62,
  activity: "light",
  goal: 0,
  pregnantOrBreastfeeding: false,
};

/** The error keys of parsing `valid` with one field replaced. */
function errorKeys(field: string, value: unknown): string[] {
  const r = ProfileSchema.safeParse({ ...valid, [field]: value });
  return r.success ? [] : r.error.issues.map((i) => i.message);
}

describe("ProfileSchema", () => {
  test("accepts a valid profile, with and without a protein override", () => {
    expect(ProfileSchema.safeParse(valid).success).toBe(true);
    expect(ProfileSchema.safeParse({ ...valid, proteinGPerKg: 2 }).success).toBe(true);
  });

  test.each([
    ["ageYears", 17, ["profile.ageYears.range"]],
    ["ageYears", 18, []],
    ["ageYears", 100, []],
    ["ageYears", 101, ["profile.ageYears.range"]],
    ["ageYears", 30.5, ["profile.ageYears.integer"]],
    ["heightCm", 129.9, ["profile.heightCm.range"]],
    ["heightCm", 130, []],
    ["heightCm", 230, []],
    ["heightCm", 230.1, ["profile.heightCm.range"]],
    ["weightKg", 34.9, ["profile.weightKg.range"]],
    ["weightKg", 35, []],
    ["weightKg", 250, []],
    ["weightKg", 250.1, ["profile.weightKg.range"]],
    ["proteinGPerKg", 1.59, ["profile.proteinGPerKg.range"]],
    ["proteinGPerKg", 1.6, []],
    ["proteinGPerKg", 2.2, []],
    ["proteinGPerKg", 2.21, ["profile.proteinGPerKg.range"]],
  ])("%s = %d gives %j", (field, value, keys) => {
    expect(errorKeys(field, value)).toEqual(keys);
  });

  test.each([
    ["sex", "other"],
    ["ageYears", "30"],
    ["ageYears", Number.NaN],
    ["heightCm", undefined],
    ["activity", "extreme"],
    ["goal", -15],
    ["pregnantOrBreastfeeding", "no"],
  ])("%s = %j gives the invalid key", (field, value) => {
    expect(errorKeys(field, value)).toEqual([`profile.${field}.invalid`]);
  });
});
