import { expect, test } from "vitest";
import { euKcal } from "./energy";

const none = {
  proteinG: 0,
  availableCarbG: 0,
  fatG: 0,
  fibreG: 0,
  alcoholG: 0,
  organicAcidsG: 0,
  polyolsG: 0,
};

test.each([
  ["protein", { proteinG: 1 }, 4],
  ["available carbs", { availableCarbG: 1 }, 4],
  ["fat", { fatG: 1 }, 9],
  ["fibre", { fibreG: 1 }, 2],
  ["alcohol", { alcoholG: 1 }, 7],
  ["organic acids", { organicAcidsG: 1 }, 3],
  ["polyols", { polyolsG: 1 }, 2.4],
])("1 g of %s gives %d kcal", (_, part, kcal) => {
  expect(euKcal({ ...none, ...part })).toBeCloseTo(kcal, 10);
});

test("sugar (SOKERI, id 1): 99.9 g available carbs → 399.6 kcal", () => {
  expect(euKcal({ ...none, availableCarbG: 99.9 })).toBeCloseTo(399.6, 10);
});
