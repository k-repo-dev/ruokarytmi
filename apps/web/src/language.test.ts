import { describe, expect, test } from "vitest";
import { pickLanguage } from "./language";

describe("pickLanguage", () => {
  test("a saved choice wins over the browser", () => {
    expect(pickLanguage("sv", ["fi-FI", "en"])).toBe("sv");
  });

  test("the first browser language that is fi, sv or en, region ignored", () => {
    expect(pickLanguage(null, ["de-DE", "sv-FI", "fi"])).toBe("sv");
    expect(pickLanguage(null, ["FI"])).toBe("fi");
  });

  test("English when nothing matches; an unknown saved value is ignored", () => {
    expect(pickLanguage(null, ["de", "fr-FR"])).toBe("en");
    expect(pickLanguage(null, [])).toBe("en");
    expect(pickLanguage("de", ["fi"])).toBe("fi");
  });
});
