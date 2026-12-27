import { describe, expect, test } from "vitest";
import { SAMPLES } from "../storage/storage.fixtures";
import { parseWeight, weightText } from "./weight";

const profile = SAMPLES.profile.profile;

describe("parseWeight", () => {
  test.each(["79,6", "79.6", " 79,6 "])("reads %j as 79.6", (text) => {
    expect(parseWeight(text, profile)).toEqual({ ok: true, kg: 79.6 });
  });

  test("the limits 35 and 250 kg are allowed", () => {
    expect(parseWeight("35", profile)).toEqual({ ok: true, kg: 35 });
    expect(parseWeight("250", profile)).toEqual({ ok: true, kg: 250 });
  });

  test.each([
    ["34,9", "profile.weightKg.range"],
    ["796", "profile.weightKg.range"],
    ["", "profile.weightKg.invalid"],
    ["-80", "profile.weightKg.invalid"],
    ["80 kg", "profile.weightKg.invalid"],
  ])("refuses %j with %s", (text, error) => {
    expect(parseWeight(text, profile)).toEqual({ ok: false, error });
  });
});

test("weightText gives back what can be typed in each language", () => {
  expect(weightText(79.6, "fi")).toBe("79,6");
  expect(weightText(79.65, "sv")).toBe("79,65");
  expect(weightText(80, "en")).toBe("80");
});
