import type { NutritionLookup, PlannedMeal, Recipe } from "@ruokarytmi/core";
import type { Ingredient } from "@ruokarytmi/fooddb";
import { useTranslation } from "react-i18next";
import { formatNumber } from "../format";
import { pickLanguage } from "../language";
import { type IngredientRow, ingredientRows } from "./meal";

/** A meal's ingredients with their amounts and notes. */
export function IngredientList(props: {
  meal: PlannedMeal;
  recipe: Recipe;
  catalog: ReadonlyMap<string, Ingredient>;
  lookup: NutritionLookup;
}) {
  const { t, i18n } = useTranslation();
  const lang = pickLanguage(i18n.language, []);
  const n = (v: number) => formatNumber(v, i18n.language);

  const amount = (row: IngredientRow) => {
    if (row.amount.kind === "grams") return t("units.g", { value: n(row.amount.grams) });
    if (row.amount.kind === "pieces") return t("units.pcs", { count: row.amount.count });
    return t("today.meal.toTaste");
  };
  const note = (row: IngredientRow) => {
    if (!row.note) return null;
    if (row.note.kind === "cooked") return t("today.meal.cooked", { grams: n(row.note.grams) });
    if (row.note.kind === "edible") return t("today.meal.edible");
    return t("units.g", { value: n(row.note.grams) });
  };

  return (
    <ul className="mt-1.5" aria-label={t("today.meal.ingredients")}>
      {ingredientRows(props.meal, props.recipe, props.catalog, props.lookup).map((row) => (
        <li
          key={row.key}
          className="flex min-h-12 items-center gap-3 border-t border-[#f1e9df] py-1.5"
        >
          <span>
            {row.names[lang]}
            {note(row) && <span className="block text-sm text-muted">{note(row)}</span>}
          </span>
          <span className="ml-auto font-bold whitespace-nowrap">{amount(row)}</span>
        </li>
      ))}
    </ul>
  );
}
