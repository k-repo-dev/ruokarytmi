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
  /** Zero tolerance for reduced costs, ratios and infeasibility; default 1e-9. */
  epsilon?: number;
}

/**
 * The smallest number the solver divides by. Smaller ones can be leftover rounding error, and
 * dividing by that makes the rest of the tableau wrong (#65).
 */
export const MIN_PIVOT = 1e-7;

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

/** A row in standard form over y ≥ 0, with `rhs ≥ 0` after flipping. */
interface Row {
  coeffs: number[];
  op: LpConstraint["op"];
  rhs: number;
}

/**
 * Rewrites `lp` over y = x − lower ≥ 0: each row's rhs drops `coeffs · lower`, and each finite
 * upper bound becomes a row `y_j <= upper − lower`. Rows with a negative rhs are flipped.
 */
function standardRows(lp: LinearProgram): Row[] {
  const lower = lp.bounds.map((b) => b.lower);
  const rows: Row[] = lp.constraints.map((c) => ({
    coeffs: [...c.coeffs],
    op: c.op,
    rhs: c.coeffs.reduce((rhs, v, j) => rhs - v * (lower[j] ?? 0), c.rhs),
  }));
  lp.bounds.forEach((b, j) => {
    if (b.upper === Infinity) return;
    const coeffs = new Array<number>(lp.bounds.length).fill(0);
    coeffs[j] = 1;
    rows.push({ coeffs, op: "<=", rhs: b.upper - b.lower });
  });
  return rows.map(flip);
}

function flip(row: Row): Row {
  if (row.rhs >= 0) return row;
  const op = row.op === "<=" ? ">=" : row.op === ">=" ? "<=" : "=";
  return { coeffs: row.coeffs.map((v) => -v), op, rhs: -row.rhs };
}

/**
 * A dense simplex tableau. Columns: the n variables, one slack (`<=`, +1) or surplus (`>=`, −1)
 * per inequality row, then one artificial per `>=` or `=` row; the last column is the rhs.
 */
class Tableau {
  readonly t: number[][];
  readonly basis: number[];
  readonly width: number;
  readonly artStart: number;
  iterations = 0;

  constructor(
    rows: Row[],
    readonly n: number,
    readonly eps: number,
    readonly maxIterations: number,
  ) {
    const slacks = rows.filter((r) => r.op !== "=").length;
    const arts = rows.filter((r) => r.op !== "<=").length;
    this.artStart = n + slacks;
    this.width = this.artStart + arts;
    this.t = [];
    this.basis = [];
    let s = n;
    let a = this.artStart;
    for (const r of rows) {
      const row = new Array<number>(this.width + 1).fill(0);
      r.coeffs.forEach((v, j) => (row[j] = v));
      row[this.width] = r.rhs;
      if (r.op !== "=") row[s] = r.op === "<=" ? 1 : -1;
      if (r.op === "<=") this.basis.push(s);
      else {
        row[a] = 1;
        this.basis.push(a++);
      }
      if (r.op !== "=") s++;
      this.t.push(row);
    }
  }

  /** The objective row for `cost`, in reduced costs; its last entry is −(objective value). */
  costRow(cost: (j: number) => number): number[] {
    const z = Array.from({ length: this.width + 1 }, (_, j) => (j < this.width ? cost(j) : 0));
    this.t.forEach((row, i) => {
      const cb = cost(this.basis[i] ?? 0);
      if (cb !== 0) for (let j = 0; j <= this.width; j++) z[j] = (z[j] ?? 0) - cb * (row[j] ?? 0);
    });
    return z;
  }

  pivot(r: number, c: number, z: number[]): void {
    const pr = this.t[r];
    if (!pr) return;
    const p = pr[c] ?? 1;
    for (let j = 0; j <= this.width; j++) pr[j] = (pr[j] ?? 0) / p;
    const eliminate = (row: number[]) => {
      const f = row[c] ?? 0;
      if (f !== 0) for (let j = 0; j <= this.width; j++) row[j] = (row[j] ?? 0) - f * (pr[j] ?? 0);
    };
    this.t.forEach((row, i) => {
      if (i !== r) eliminate(row);
    });
    eliminate(z);
    this.basis[r] = c;
  }

  /** Minimises `z` with Bland's rule over the columns below `limit`. */
  run(z: number[], limit: number): "optimal" | "unbounded" | "iterationLimit" {
    for (;;) {
      let c = -1;
      for (let j = 0; j < limit; j++) {
        if ((z[j] ?? 0) < -this.eps) {
          c = j;
          break;
        }
      }
      if (c < 0) return "optimal";
      let r = -1;
      let best = Infinity;
      this.t.forEach((row, i) => {
        const a = row[c] ?? 0;
        if (a <= MIN_PIVOT) return;
        const ratio = Math.max(0, row[this.width] ?? 0) / a;
        const tie = Math.abs(ratio - best) <= this.eps;
        if (ratio < best - this.eps || (tie && (this.basis[i] ?? 0) < (this.basis[r] ?? 0))) {
          best = ratio;
          r = i;
        }
      });
      if (r < 0) return "unbounded";
      if (this.iterations >= this.maxIterations) return "iterationLimit";
      this.iterations++;
      this.pivot(r, c, z);
    }
  }
}

/**
 * Solves `lp` with a dense two-phase simplex and Bland's rule (P4). Throws only on malformed
 * input (see `checkLp`); infeasible, unbounded and iteration-limited problems are statuses.
 */
export function solveLp(lp: LinearProgram, opts: LpOptions = {}): LpResult {
  checkLp(lp, opts);
  const eps = opts.epsilon ?? 1e-9;
  const n = lp.objective.length;
  const rows = standardRows(lp);
  const tab = new Tableau(rows, n, eps, opts.maxIterations ?? 10_000);

  if (tab.artStart < tab.width) {
    const z1 = tab.costRow((j) => (j >= tab.artStart ? 1 : 0));
    const phase1 = tab.run(z1, tab.width);
    if (phase1 === "iterationLimit") return { status: "iterationLimit" };
    const scale = Math.max(1, ...rows.map((r) => r.rhs));
    if (-(z1[tab.width] ?? 0) > eps * scale) return { status: "infeasible" };
    // Drive artificials at zero out of the basis; a row with no other nonzero is redundant.
    tab.basis.forEach((b, i) => {
      if (b < tab.artStart) return;
      const row = tab.t[i] ?? [];
      const c = row.findIndex((v, j) => j < tab.artStart && Math.abs(v) > MIN_PIVOT);
      if (c >= 0) tab.pivot(i, c, z1);
    });
  }

  const z2 = tab.costRow((j) => (j < n ? (lp.objective[j] ?? 0) : 0));
  const phase2 = tab.run(z2, tab.artStart);
  if (phase2 !== "optimal") return { status: phase2 };

  const y = new Array<number>(n).fill(0);
  tab.basis.forEach((b, i) => {
    if (b < n) y[b] = tab.t[i]?.[tab.width] ?? 0;
  });
  const x = y.map((v, j) => v + (lp.bounds[j]?.lower ?? 0));
  const objective = x.reduce((sum, v, j) => sum + v * (lp.objective[j] ?? 0), 0);
  return { status: "optimal", x, objective };
}
