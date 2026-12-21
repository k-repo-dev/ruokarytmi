import { describe, expect, test } from "vitest";
import { roundHalfUp } from "./energy";

describe("roundHalfUp", () => {
  test.each([
    [2621.05, 2620],
    [2625, 2630],
    [1353.51, 1350],
  ])("%d to the nearest 10 is %d", (value, expected) => {
    expect(roundHalfUp(value, 10)).toBe(expected);
  });
});
