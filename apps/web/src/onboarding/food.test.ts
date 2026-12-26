import { describe, expect, test } from "vitest";
import { checkFood, EMPTY_FOOD, slotsOf } from "./food";

describe("slotsOf and checkFood", () => {
  test("the default is three meals and one snack", () => {
    expect(slotsOf(EMPTY_FOOD)).toEqual(["breakfast", "lunch", "dinner", "snack"]);
    expect(checkFood(EMPTY_FOOD)).toBeNull();
  });

  test("two snacks make two snack slots; 3 to 5 slots are allowed", () => {
    const noBreakfast = { ...EMPTY_FOOD, meals: { ...EMPTY_FOOD.meals, breakfast: false } };
    expect(slotsOf({ ...noBreakfast, snacks: 2 })).toEqual(["lunch", "dinner", "snack", "snack"]);
    expect(checkFood({ ...EMPTY_FOOD, snacks: 2 })).toBeNull();
    expect(checkFood({ ...EMPTY_FOOD, snacks: 0 })).toBeNull();
    expect(checkFood({ ...noBreakfast, snacks: 0 })).toBe("onboarding.food.slotCount");
  });
});
