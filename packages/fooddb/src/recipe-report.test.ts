import type { Recipe } from "@ruokarytmi/core";
import { expect, test } from "vitest";
import { unreviewedReport } from "./recipe-report";

const recipe = (id: string, fi: boolean, sv: boolean, en: boolean): Recipe => ({
  id,
  slots: ["snack"],
  names: { fi: id, sv: id, en: id },
  steps: { fi: ["-"], sv: ["-"], en: ["-"] },
  reviewed: { fi, sv, en },
  ingredients: [{ key: "banana", role: "carb", minG: 50, baseG: 100, maxG: 150 }],
  source: "library",
});

test("lists unreviewed recipes per language with counts", () => {
  expect(unreviewedReport([recipe("a", true, false, true), recipe("b", false, false, true)])).toBe(
    [
      "Unreviewed recipe text (R4)",
      "",
      "fi: 1 of 2 unreviewed",
      "  - b",
      "sv: 2 of 2 unreviewed",
      "  - a",
      "  - b",
      "en: 0 of 2 unreviewed",
    ].join("\n"),
  );
});
