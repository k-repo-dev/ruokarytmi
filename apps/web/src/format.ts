/** Whole numbers with the language's grouping: 2,620 in English, 2 620 in Finnish. */
export function formatNumber(value: number, language: string, decimals = 0): string {
  return new Intl.NumberFormat(language, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

/** A goal as a signed percentage: −5%, +10%, 0%. */
export function formatGoal(goal: number, language: string): string {
  return new Intl.NumberFormat(language, { style: "percent", signDisplay: "exceptZero" }).format(
    goal / 100,
  );
}

/** A signed percentage with one decimal: +0.7%, −8.4% (fi: −8,4 %). */
export function formatDiffPct(value: number, language: string): string {
  return new Intl.NumberFormat(language, {
    style: "percent",
    signDisplay: "exceptZero",
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(value / 100);
}

/** A signed number, whole by default: +4, −10, 0. */
export function formatSigned(value: number, language: string, decimals = 0): string {
  return new Intl.NumberFormat(language, {
    signDisplay: "exceptZero",
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}
