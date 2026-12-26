import { catalog, catalogLookup } from "@ruokarytmi/fooddb";
import { nutritionLookup } from "@ruokarytmi/fooddb";
import { describe, expect, test } from "vitest";
import { EMPTY_FOOD } from "../onboarding/food";
import { onboardingRecords } from "../onboarding/records";
import { planFirstWeek } from "../plan";
import { libraryRecipes } from "../today/data";
import { shoppingRange, shoppingView, tickedKeys } from "./list";

const records = onboardingRecords({
  eligibility: { isAdult: true, pregnantOrBreastfeeding: false, edHistoryOrMedical: false },
  body: { sex: "male", age: "30", height: "180", weight: "80", activity: "moderate" },
  goal: { direction: "lose", pace: "comfortable", recent: "maintaining", style: "gradual" },
  food: EMPTY_FOOD,
});
const plan = (startDate: string, seed: number) =>
  planFirstWeek({
    ...records,
    startDate,
    seed,
    recipes: libraryRecipes(),
    lookup: nutritionLookup,
  });
const week = plan("2026-12-26", 7);
const byKey = new Map(catalog.map((i) => [i.key, i]));
const none = { from: null, to: null };

describe("shoppingRange", () => {
  test("default: today to the plan's last day", () => {
    expect(shoppingRange([week], "2026-12-28", none)).toMatchObject({
      from: "2026-12-28",
      to: "2027-01-01",
    });
  });

  test("a plan that starts later starts the range; no plan holds today → null", () => {
    expect(shoppingRange([week], "2026-12-20", none)?.from).toBe("2026-12-26");
    expect(shoppingRange([week], "2027-01-05", none)).toBeNull();
  });

  test("the asked range is kept when the plan has it; to before from moves up to the end", () => {
    const asked = shoppingRange([week], "2026-12-26", { from: "2026-12-27", to: "2026-12-29" });
    expect(asked).toMatchObject({ from: "2026-12-27", to: "2026-12-29" });
    expect(asked?.dates).toHaveLength(7);
    expect(
      shoppingRange([week], "2026-12-26", { from: "2026-12-29", to: "2026-12-27" }),
    ).toMatchObject({ from: "2026-12-29", to: "2027-01-01" });
    expect(
      shoppingRange([week], "2026-12-26", { from: "2025-01-01", to: "2026-12-27" }),
    ).toMatchObject({ from: "2026-12-26", to: "2026-12-27" });
  });

  test("from picks the plan that holds it, the latest one on overlap", () => {
    const later = plan("2026-12-29", 3);
    const r = shoppingRange([week, later], "2026-12-26", { from: "2027-01-03", to: null });
    expect(r?.record).toBe(later);
    expect(r?.to).toBe("2027-01-04");
  });
});

describe("shoppingView", () => {
  test("rows are sorted by name in the language; peeled items carry their edible share", () => {
    const range = shoppingRange([week], "2026-12-26", none);
    if (!range) throw new Error("no range");
    for (const lang of ["fi", "sv", "en"] as const) {
      const view = shoppingView(range, libraryRecipes(), catalogLookup, byKey, lang);
      for (const { rows } of view.sections) {
        const names = rows.map((r) => r.name);
        expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, lang)));
      }
      expect(view.pantry).toEqual([...view.pantry].sort((a, b) => a.localeCompare(b, lang)));
    }
    const view = shoppingView(range, libraryRecipes(), catalogLookup, byKey, "en");
    const rows = view.sections.flatMap((s) => s.rows);
    for (const row of rows) {
      const pct = catalogLookup(row.key).ediblePct;
      expect(row.ediblePct).toBe(pct < 100 ? pct : undefined);
      expect(row.name).toBe(byKey.get(row.key)?.names.en);
    }
    expect(view.pantry.length).toBeGreaterThan(0);
  });
});

describe("tickedKeys", () => {
  test("only the ticks of the exact range", () => {
    const range = { from: "2026-12-26", to: "2026-12-28" };
    const ticks = [
      { ...range, itemKey: "banana" },
      { ...range, itemKey: "eggs" },
      { from: "2026-12-26", to: "2026-12-27", itemKey: "apple" },
      { from: "2026-12-27", to: "2026-12-28", itemKey: "pear" },
    ];
    expect(tickedKeys(ticks, range)).toEqual(new Set(["banana", "eggs"]));
  });
});
