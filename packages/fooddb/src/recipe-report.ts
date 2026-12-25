import { type Langs, type Recipe } from "@ruokarytmi/core";

const LANGS: (keyof Langs)[] = ["fi", "sv", "en"];

/** The recipes whose text in each language nobody has reviewed yet (R4), as plain text. */
export function unreviewedReport(recipes: Recipe[]): string {
  const lines = ["Unreviewed recipe text (R4)", ""];
  for (const lang of LANGS) {
    const ids = recipes.filter((r) => !r.reviewed[lang]).map((r) => r.id);
    lines.push(`${lang}: ${String(ids.length)} of ${String(recipes.length)} unreviewed`);
    for (const id of ids) lines.push(`  - ${id}`);
  }
  return lines.join("\n");
}
