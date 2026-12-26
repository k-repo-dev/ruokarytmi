import type { DayPlan } from "@ruokarytmi/core";
import { describe, expect, test } from "vitest";
import type { PlanRecord } from "../storage";
import { batchPart, chosenDay, gapParts } from "./week";

const day = (date: string): DayPlan => ({
  date,
  meals: [],
  totals: { kcal: 0, proteinG: 0, fatG: 0, carbG: 0 },
  status: { kind: "onTarget" },
});
const record: PlanRecord = {
  weekStart: "2026-12-26",
  plan: { days: ["2026-12-26", "2026-12-27"].map(day), emptySlots: [] },
  fixed: {},
};

describe("week helpers", () => {
  test("chosenDay: the date when planned, else the first day", () => {
    expect(chosenDay(record, "2026-12-27")?.date).toBe("2026-12-27");
    expect(chosenDay(record, "2027-01-05")?.date).toBe("2026-12-26");
  });

  test("gapParts: only what is outside the tolerance; both when the numbers are on the edge", () => {
    expect(gapParts({ kind: "onTarget" })).toBeNull();
    expect(gapParts({ kind: "gap", kcalDiffPct: -1.2, proteinDiffG: -14 })).toEqual({
      kcalDiffPct: null,
      proteinDiffG: -14,
    });
    expect(gapParts({ kind: "gap", kcalDiffPct: 8.4, proteinDiffG: 10 })).toEqual({
      kcalDiffPct: 8.4,
      proteinDiffG: null,
    });
    expect(gapParts({ kind: "gap", kcalDiffPct: -8.4, proteinDiffG: -16 })).toEqual({
      kcalDiffPct: -8.4,
      proteinDiffG: -16,
    });
    expect(gapParts({ kind: "gap", kcalDiffPct: 5, proteinDiffG: -10 })).toEqual({
      kcalDiffPct: 5,
      proteinDiffG: -10,
    });
  });

  test("batchPart: the earlier day cooks (1/2), the later one eats the leftovers (2/2)", () => {
    const d = day("2026-12-27");
    expect(batchPart(d, "2026-12-28")).toBe(1);
    expect(batchPart(d, "2026-12-26")).toBe(2);
    expect(batchPart(d, undefined)).toBeNull();
  });
});
