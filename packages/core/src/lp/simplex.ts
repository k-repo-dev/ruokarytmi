/** One row of a linear program: `coeffs · x op rhs`. */
export interface LpConstraint {
  coeffs: number[];
  op: "<=" | ">=" | "=";
  rhs: number;
}

/** A variable's bounds: `lower` is finite, `upper` may be `Infinity`. */
export interface LpBound {
  lower: number;
  upper: number;
}

/** Minimise `objective · x` subject to the constraints and bounds (P4). */
export interface LinearProgram {
  objective: number[];
  constraints: LpConstraint[];
  bounds: LpBound[];
}

export type LpResult =
  | { status: "optimal"; x: number[]; objective: number }
  | { status: "infeasible" }
  | { status: "unbounded" }
  | { status: "iterationLimit" };

export interface LpOptions {
  /** Most pivots over both phases; default 10,000. */
  maxIterations?: number;
  /** Zero tolerance for pivots and reduced costs; default 1e-9. */
  epsilon?: number;
}

const OPS = new Set(["<=", ">=", "="]);

/**
 * Throws on malformed input: lengths that differ, a non-finite number (only `upper` may be
 * `Infinity`), an unknown operator, `lower > upper`, or bad options. Anything the problem
 * itself causes, such as infeasibility, is a status of `solveLp` instead.
 */
export function checkLp(lp: LinearProgram, opts: LpOptions = {}): void {
  const n = lp.objective.length;
  const finite = (v: number, what: string) => {
    if (!Number.isFinite(v)) throw new Error(`${what} must be finite, got ${String(v)}`);
  };
  lp.objective.forEach((v, j) => {
    finite(v, `objective[${String(j)}]`);
  });
  lp.constraints.forEach((c, i) => {
    const where = `constraints[${String(i)}]`;
    if (c.coeffs.length !== n) {
      throw new Error(`${where} has ${String(c.coeffs.length)} coeffs, expected ${String(n)}`);
    }
    c.coeffs.forEach((v, j) => {
      finite(v, `${where}.coeffs[${String(j)}]`);
    });
    if (!OPS.has(c.op)) throw new Error(`${where}.op must be <=, >= or =`);
    finite(c.rhs, `${where}.rhs`);
  });
  if (lp.bounds.length !== n) {
    throw new Error(`bounds has ${String(lp.bounds.length)} entries, expected ${String(n)}`);
  }
  lp.bounds.forEach((b, j) => {
    const where = `bounds[${String(j)}]`;
    finite(b.lower, `${where}.lower`);
    if (Number.isNaN(b.upper) || b.upper === -Infinity) {
      throw new Error(`${where}.upper must be a number or Infinity`);
    }
    if (b.lower > b.upper) throw new Error(`${where}: lower > upper`);
  });
  const { maxIterations, epsilon } = opts;
  if (maxIterations !== undefined && !(Number.isInteger(maxIterations) && maxIterations > 0)) {
    throw new Error("maxIterations must be a positive integer");
  }
  if (epsilon !== undefined && !(epsilon > 0 && epsilon < 1)) {
    throw new Error("epsilon must be between 0 and 1");
  }
}
