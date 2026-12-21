import { describe, expect, test } from "vitest";
import { bmrKcal, targetKcal, tdeeKcal } from "./energy";
import { macroTargets } from "./macros";
import {
  type Profile,
  ProfileSchema,
  allowedGoals,
  eligibility,
  parseDecimalInput,
} from "./profile";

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

describe("allowedGoals", () => {
  test("case D: both deficits fall below the 1,200 kcal floor", () => {
    const d: Profile = {
      ...valid,
      sex: "female",
      ageYears: 75,
      weightKg: 50,
      heightCm: 155,
      activity: "sedentary",
    };
    expect(allowedGoals(d)).toEqual([0, 5, 10]);
  });

  test("a deficit exactly on the floor is allowed: average, 60 y, 60 kg, 165 cm → 1,350 kcal", () => {
    const p: Profile = {
      ...valid,
      sex: "average",
      ageYears: 60,
      weightKg: 60,
      heightCm: 165,
      activity: "sedentary",
    };
    expect(targetKcal(tdeeKcal(bmrKcal(p), p.activity), -10)).toBe(1350);
    expect(allowedGoals(p)).toEqual([-10, -5, 0, 5, 10]);
  });

  test("pregnant or breastfeeding: maintenance only", () => {
    expect(allowedGoals({ ...valid, pregnantOrBreastfeeding: true })).toEqual([0]);
  });

  test("maintenance below the floor with 2.2 g/kg protein still gives ok macros", () => {
    const p: Profile = {
      ...valid,
      ageYears: 100,
      weightKg: 50.6,
      heightCm: 130,
      activity: "sedentary",
      proteinGPerKg: 2.2,
    };
    const kcal = targetKcal(tdeeKcal(bmrKcal(p), p.activity), 0);
    expect(kcal).toBeLessThan(1200);
    expect(allowedGoals(p)).toEqual([0, 5, 10]);
    expect(macroTargets({ ...p, kcal, goal: 0 }).ok).toBe(true);
  });
});

describe("eligibility", () => {
  test.each([
    [true, false, false, { blocked: false, maintenanceOnly: false, showProfessionalNotice: false }],
    [true, false, true, { blocked: false, maintenanceOnly: false, showProfessionalNotice: true }],
    [true, true, false, { blocked: false, maintenanceOnly: true, showProfessionalNotice: false }],
    [true, true, true, { blocked: false, maintenanceOnly: true, showProfessionalNotice: true }],
    [false, false, false, { blocked: true, maintenanceOnly: false, showProfessionalNotice: false }],
    [false, false, true, { blocked: true, maintenanceOnly: false, showProfessionalNotice: true }],
    [false, true, false, { blocked: true, maintenanceOnly: true, showProfessionalNotice: false }],
    [false, true, true, { blocked: true, maintenanceOnly: true, showProfessionalNotice: true }],
  ])(
    "adult %s, pregnant/breastfeeding %s, ED/medical %s",
    (isAdult, pregnantOrBreastfeeding, edHistoryOrMedical, expected) => {
      expect(eligibility({ isAdult, pregnantOrBreastfeeding, edHistoryOrMedical })).toEqual(
        expected,
      );
    },
  );
});

describe("parseDecimalInput", () => {
  test.each([
    ["79,6", 79.6],
    ["79.6", 79.6],
    [" 79,6 ", 79.6],
    ["79,", 79],
    ["79", 79],
    ["abc", null],
    ["1,2,3", null],
    ["", null],
    ["-5", null],
    [",5", null],
  ])("%j → %s", (text, expected) => {
    expect(parseDecimalInput(text)).toBe(expected);
  });
});
