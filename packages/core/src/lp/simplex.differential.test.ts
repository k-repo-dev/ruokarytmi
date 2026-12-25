import * as fc from "fast-check";
import loadHighs, { type Highs } from "highs";
import { beforeAll, expect, test } from "vitest";
import { type LinearProgram, type LpConstraint, solveLp } from "./simplex";

let highs: Highs;
beforeAll(async () => {
  highs = await loadHighs();
});

const terms = (coeffs: number[]) =>
  coeffs.map((v, j) => `${v < 0 ? "-" : "+"} ${String(Math.abs(v))} x${String(j)}`).join(" ");

/** `lp` in CPLEX LP format, the text HiGHS reads. */
function toLpFormat(lp: LinearProgram): string {
  return [
    "Minimize",
    ` obj: ${terms(lp.objective)}`,
    "Subject To",
    ...lp.constraints.map((c, i) => ` c${String(i)}: ${terms(c.coeffs)} ${c.op} ${String(c.rhs)}`),
    "Bounds",
    ...lp.bounds.map((b, j) => ` ${String(b.lower)} <= x${String(j)} <= ${String(b.upper)}`),
    "End",
  ].join("\n");
}

const STATUS: Record<string, string> = {
  Optimal: "optimal",
  Infeasible: "infeasible",
  Unbounded: "unbounded",
};

const coef = fc.integer({ min: -10, max: 10 });
const ops: LpConstraint["op"][] = ["<=", ">=", "="];

/**
 * A random feasible LP (#9): 2–25 variables, 1–15 rows, integer coefficients −10…10, bounds
 * 0…100. A point x0 inside the bounds is drawn first and each rhs is set so that x0 satisfies
 * its row, with an integer slack 0…50 on inequalities.
 */
const feasibleLp = fc.integer({ min: 2, max: 25 }).chain((n) =>
  fc
    .record({
      objective: fc.array(coef, { minLength: n, maxLength: n }),
      bounds: fc.array(fc.tuple(fc.nat(100), fc.nat(100)), { minLength: n, maxLength: n }),
      point: fc.array(fc.double({ min: 0, max: 1, noNaN: true }), { minLength: n, maxLength: n }),
      rows: fc.array(
        fc.record({
          coeffs: fc.array(coef, { minLength: n, maxLength: n }),
          op: fc.constantFrom(...ops),
          slack: fc.nat(50),
        }),
        { minLength: 1, maxLength: 15 },
      ),
    })
    .map(({ objective, bounds: pairs, point, rows }): LinearProgram => {
      const bounds = pairs.map(([a, b]) => ({ lower: Math.min(a, b), upper: Math.max(a, b) }));
      const x0 = bounds.map((b, j) => b.lower + Math.round((point[j] ?? 0) * (b.upper - b.lower)));
      const constraints = rows.map(({ coeffs, op, slack }) => {
        const ax = coeffs.reduce((s, v, j) => s + v * (x0[j] ?? 0), 0);
        const rhs = op === "<=" ? ax + slack : op === ">=" ? ax - slack : ax;
        return { coeffs, op, rhs };
      });
      return { objective, constraints, bounds };
    }),
);

test("matches HiGHS on 1,000 random feasible problems", async () => {
  await fc.assert(
    fc.property(feasibleLp, (lp) => {
      const ref = highs.solve(toLpFormat(lp), { output_flag: false });
      const ours = solveLp(lp);
      expect(ours.status).toBe(STATUS[ref.Status] ?? ref.Status);
      if (ours.status !== "optimal") return;

      const scale = Math.max(1, Math.abs(ref.ObjectiveValue));
      expect(Math.abs(ours.objective - ref.ObjectiveValue)).toBeLessThanOrEqual(1e-6 * scale);
      const tol = 1e-7;
      lp.bounds.forEach((b, j) => {
        const v = ours.x[j] ?? NaN;
        expect(v).toBeGreaterThanOrEqual(b.lower - tol);
        expect(v).toBeLessThanOrEqual(b.upper + tol);
      });
      for (const c of lp.constraints) {
        const ax = c.coeffs.reduce((s, v, j) => s + v * (ours.x[j] ?? NaN), 0);
        if (c.op !== ">=") expect(ax).toBeLessThanOrEqual(c.rhs + tol);
        if (c.op !== "<=") expect(ax).toBeGreaterThanOrEqual(c.rhs - tol);
      }
    }),
    { numRuns: 1000 },
  );
}, 60_000);
