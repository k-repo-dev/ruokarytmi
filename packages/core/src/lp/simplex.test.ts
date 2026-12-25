import { describe, expect, test } from "vitest";
import { checkLp, type LinearProgram, solveLp } from "./simplex";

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

const free = (n: number) => Array.from({ length: n }, () => ({ lower: 0, upper: Infinity }));

describe("solveLp: two-phase tableau", () => {
  test("<= rows only: phase 1 is skipped", () => {
    // max x + y s.t. x + 2y <= 4, 3x + y <= 6 → x = 1.6, y = 1.2
    const r = solveLp({
      objective: [-1, -1],
      constraints: [
        { coeffs: [1, 2], op: "<=", rhs: 4 },
        { coeffs: [3, 1], op: "<=", rhs: 6 },
      ],
      bounds: free(2),
    });
    expect(r.status).toBe("optimal");
    if (r.status !== "optimal") return;
    expect(r.x[0]).toBeCloseTo(1.6, 9);
    expect(r.x[1]).toBeCloseTo(1.2, 9);
    expect(r.objective).toBeCloseTo(-2.8, 9);
  });

  test(">= rows need phase 1", () => {
    // min 2x + 3y s.t. x + y >= 4, x >= 1 → x = 4, y = 0
    const r = solveLp({
      objective: [2, 3],
      constraints: [
        { coeffs: [1, 1], op: ">=", rhs: 4 },
        { coeffs: [1, 0], op: ">=", rhs: 1 },
      ],
      bounds: free(2),
    });
    expect(r).toMatchObject({ status: "optimal", objective: 8 });
  });

  test("a row with a negative rhs is flipped", () => {
    // -x - y >= -3 is x + y <= 3; max x + 2y → y = 3
    const r = solveLp({
      objective: [-1, -2],
      constraints: [{ coeffs: [-1, -1], op: ">=", rhs: -3 }],
      bounds: free(2),
    });
    expect(r).toMatchObject({ status: "optimal", objective: -6, x: [0, 3] });
  });

  test("infeasible when phase 1 can't reach 0", () => {
    const r = solveLp({
      objective: [1],
      constraints: [
        { coeffs: [1], op: "<=", rhs: 1 },
        { coeffs: [1], op: ">=", rhs: 2 },
      ],
      bounds: free(1),
    });
    expect(r).toEqual({ status: "infeasible" });
  });

  test("unbounded when the entering column has no positive entry", () => {
    const r = solveLp({
      objective: [-1, 0],
      constraints: [{ coeffs: [1, -1], op: "<=", rhs: 1 }],
      bounds: free(2),
    });
    expect(r).toEqual({ status: "unbounded" });
  });

  test("iterationLimit when maxIterations runs out", () => {
    const lp: LinearProgram = {
      objective: [-1, -1],
      constraints: [
        { coeffs: [1, 2], op: "<=", rhs: 4 },
        { coeffs: [3, 1], op: "<=", rhs: 6 },
      ],
      bounds: free(2),
    };
    expect(solveLp(lp, { maxIterations: 1 })).toEqual({ status: "iterationLimit" });
    expect(solveLp(lp, { maxIterations: 2 }).status).toBe("optimal");
  });

  test("no constraints: the optimum sits at the lower bounds", () => {
    expect(solveLp({ objective: [1, 2], constraints: [], bounds: free(2) })).toMatchObject({
      status: "optimal",
      x: [0, 0],
      objective: 0,
    });
  });
});
