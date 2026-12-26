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
