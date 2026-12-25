import { describe, expect, test } from "vitest";
import { checkLp, type LinearProgram } from "./simplex";

const lp: LinearProgram = {
  objective: [1, 2],
  constraints: [{ coeffs: [1, 1], op: ">=", rhs: 1 }],
  bounds: [
    { lower: 0, upper: Infinity },
    { lower: -5, upper: 5 },
  ],
};

describe("checkLp", () => {
  test("accepts a well-formed program, with Infinity as an upper bound", () => {
    expect(() => {
      checkLp(lp);
    }).not.toThrow();
  });

  test.each<[string, LinearProgram, RegExp]>([
    [
      "coeffs of the wrong length",
      { ...lp, constraints: [{ coeffs: [1], op: "<=", rhs: 1 }] },
      /coeffs/,
    ],
    ["bounds of the wrong length", { ...lp, bounds: [{ lower: 0, upper: 1 }] }, /bounds has 1/],
    [
      "lower > upper",
      { ...lp, bounds: [lp.bounds[0], { lower: 2, upper: 1 }] } as LinearProgram,
      /lower > upper/,
    ],
    [
      "an infinite lower bound",
      { ...lp, bounds: [lp.bounds[0], { lower: -Infinity, upper: 1 }] } as LinearProgram,
      /lower must be finite/,
    ],
    [
      "a NaN upper bound",
      { ...lp, bounds: [lp.bounds[0], { lower: 0, upper: NaN }] } as LinearProgram,
      /upper/,
    ],
    ["a NaN coefficient", { ...lp, objective: [1, NaN] }, /objective\[1\]/],
    [
      "an infinite rhs",
      { ...lp, constraints: [{ coeffs: [1, 1], op: "<=", rhs: Infinity }] },
      /rhs/,
    ],
    [
      "an unknown operator",
      { ...lp, constraints: [{ coeffs: [1, 1], op: "<" as "<=", rhs: 1 }] },
      /op/,
    ],
  ])("throws on %s", (_, bad, message) => {
    expect(() => {
      checkLp(bad);
    }).toThrow(message);
  });

  test.each([{ maxIterations: 0 }, { maxIterations: 1.5 }, { epsilon: 0 }, { epsilon: -1 }])(
    "throws on bad options %o",
    (opts) => {
      expect(() => {
        checkLp(lp, opts);
      }).toThrow();
    },
  );
});
