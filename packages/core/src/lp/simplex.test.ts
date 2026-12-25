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

describe("solveLp: bounds and equality rows", () => {
  test("variables are shifted by their lower bound", () => {
    // min x + y with 2 <= x, 3 <= y, x + y >= 4 → bounds bind: x = 2, y = 3
    const r = solveLp({
      objective: [1, 1],
      constraints: [{ coeffs: [1, 1], op: ">=", rhs: 4 }],
      bounds: [
        { lower: 2, upper: Infinity },
        { lower: 3, upper: Infinity },
      ],
    });
    expect(r).toMatchObject({ status: "optimal", x: [2, 3], objective: 5 });
  });

  test("negative lower bounds", () => {
    // min x with -5 <= x <= 5 → x = -5
    const r = solveLp({ objective: [1], constraints: [], bounds: [{ lower: -5, upper: 5 }] });
    expect(r).toMatchObject({ status: "optimal", x: [-5], objective: -5 });
  });

  test("a finite upper bound caps an otherwise unbounded variable", () => {
    const r = solveLp({ objective: [-1], constraints: [], bounds: [{ lower: 0, upper: 7 }] });
    expect(r).toMatchObject({ status: "optimal", x: [7], objective: -7 });
  });

  test("lower === upper fixes the variable", () => {
    const r = solveLp({
      objective: [-1, -1],
      constraints: [{ coeffs: [1, 1], op: "<=", rhs: 10 }],
      bounds: [
        { lower: 4, upper: 4 },
        { lower: 0, upper: Infinity },
      ],
    });
    expect(r).toMatchObject({ status: "optimal", x: [4, 6], objective: -10 });
  });

  test("an equality row", () => {
    // min x + 2y s.t. x + y = 3, x <= 2 → x = 2, y = 1
    const r = solveLp({
      objective: [1, 2],
      constraints: [{ coeffs: [1, 1], op: "=", rhs: 3 }],
      bounds: [
        { lower: 0, upper: 2 },
        { lower: 0, upper: Infinity },
      ],
    });
    expect(r).toMatchObject({ status: "optimal", objective: 4 });
    if (r.status === "optimal") {
      expect(r.x[0]).toBeCloseTo(2, 9);
      expect(r.x[1]).toBeCloseTo(1, 9);
    }
  });

  test("an equality row whose rhs turns negative after the shift is flipped", () => {
    // x + y = 1 with x >= 3 is infeasible for y >= 0, feasible for y >= -5
    const row = { coeffs: [1, 1], op: "=" as const, rhs: 1 };
    const x = { lower: 3, upper: Infinity };
    expect(
      solveLp({ objective: [0, 1], constraints: [row], bounds: [x, { lower: 0, upper: 9 }] }),
    ).toEqual({ status: "infeasible" });
    expect(
      solveLp({ objective: [0, 1], constraints: [row], bounds: [x, { lower: -5, upper: 9 }] }),
    ).toMatchObject({ status: "optimal", x: [6, -5], objective: -5 });
  });

  test("a redundant equality row leaves an artificial basic at 0", () => {
    const r = solveLp({
      objective: [1, 3],
      constraints: [
        { coeffs: [1, 1], op: "=", rhs: 2 },
        { coeffs: [2, 2], op: "=", rhs: 4 },
      ],
      bounds: free(2),
    });
    expect(r).toMatchObject({ status: "optimal", x: [2, 0], objective: 2 });
  });

  test("bounds that conflict with a row are infeasible", () => {
    const r = solveLp({
      objective: [1],
      constraints: [{ coeffs: [1], op: ">=", rhs: 8 }],
      bounds: [{ lower: 0, upper: 7 }],
    });
    expect(r).toEqual({ status: "infeasible" });
  });
});

describe("solveLp: hand-checked cases", () => {
  test("textbook: Wyndor Glass (Hillier and Lieberman) → x = 2, y = 6, profit 36", () => {
    // max 3x + 5y s.t. x <= 4, 2y <= 12, 3x + 2y <= 18
    const r = solveLp({
      objective: [-3, -5],
      constraints: [
        { coeffs: [1, 0], op: "<=", rhs: 4 },
        { coeffs: [0, 2], op: "<=", rhs: 12 },
        { coeffs: [3, 2], op: "<=", rhs: 18 },
      ],
      bounds: free(2),
    });
    expect(r).toMatchObject({ status: "optimal", x: [2, 6], objective: -36 });
  });

  test("equality-constrained: x + y + z = 10, x − y = 2 → (6, 4, 0), 14", () => {
    // min x + 2y + 3z; on the rows, objective = 14 + 1.5z, so z = 0
    const r = solveLp({
      objective: [1, 2, 3],
      constraints: [
        { coeffs: [1, 1, 1], op: "=", rhs: 10 },
        { coeffs: [1, -1, 0], op: "=", rhs: 2 },
      ],
      bounds: free(3),
    });
    expect(r.status).toBe("optimal");
    if (r.status !== "optimal") return;
    expect(r.objective).toBeCloseTo(14, 9);
    r.x.forEach((v, j) => {
      expect(v).toBeCloseTo([6, 4, 0][j] ?? NaN, 9);
    });
  });

  test("infeasible: x + y <= 1 and x + y >= 3", () => {
    const r = solveLp({
      objective: [1, 1],
      constraints: [
        { coeffs: [1, 1], op: "<=", rhs: 1 },
        { coeffs: [1, 1], op: ">=", rhs: 3 },
      ],
      bounds: free(2),
    });
    expect(r).toEqual({ status: "infeasible" });
  });

  test("unbounded: min −x − y with |x − y| <= 1", () => {
    const r = solveLp({
      objective: [-1, -1],
      constraints: [
        { coeffs: [1, -1], op: "<=", rhs: 1 },
        { coeffs: [-1, 1], op: "<=", rhs: 1 },
      ],
      bounds: free(2),
    });
    expect(r).toEqual({ status: "unbounded" });
  });

  test("Beale's cycling example (1955) terminates at −1/20", () => {
    // min −3/4 x4 + 150 x5 − 1/50 x6 + 6 x7; the largest-coefficient rule cycles on it
    const r = solveLp({
      objective: [-3 / 4, 150, -1 / 50, 6],
      constraints: [
        { coeffs: [1 / 4, -60, -1 / 25, 9], op: "<=", rhs: 0 },
        { coeffs: [1 / 2, -90, -1 / 50, 3], op: "<=", rhs: 0 },
        { coeffs: [0, 0, 1, 0], op: "<=", rhs: 1 },
      ],
      bounds: free(4),
    });
    expect(r.status).toBe("optimal");
    if (r.status !== "optimal") return;
    expect(r.objective).toBeCloseTo(-1 / 20, 12);
    r.x.forEach((v, j) => {
      expect(v).toBeCloseTo([1 / 25, 0, 1, 0][j] ?? NaN, 12);
    });
  });
});
