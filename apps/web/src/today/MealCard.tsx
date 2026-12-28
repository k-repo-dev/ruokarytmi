import type { NutritionLookup, PlannedMeal, Recipe } from "@ruokarytmi/core";
import type { Ingredient } from "@ruokarytmi/fooddb";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { formatNumber } from "../format";
import { pickLanguage } from "../language";
import { IngredientList } from "./IngredientList";
import { mealTotals, showsAiTranslated, textLanguage } from "./meal";

const SLOT_TINT = {
  breakfast: "bg-[#f6e7c8]",
  lunch: "bg-[#e9ecd6]",
  dinner: "bg-[#f3dcd6]",
  snack: "bg-[#efe4d8]",
} as const;

/** One meal of the day as in the mockup: photo slot, labels, chips, ingredients and steps. */
export function MealCard(props: {
  meal: PlannedMeal;
  recipe: Recipe;
  catalog: ReadonlyMap<string, Ingredient>;
  lookup: NutritionLookup;
  eaten: boolean;
  /** The eaten, lock, swap and save controls. */
  actions?: ReactNode;
}) {
  const { meal, recipe, catalog, lookup, eaten, actions } = props;
  const { t, i18n } = useTranslation();
  const lang = pickLanguage(i18n.language, []);
  const n = (v: number) => formatNumber(v, i18n.language);
  const textLang = textLanguage(recipe, lang);
  const totals = mealTotals(meal, recipe, lookup);
  const labels = [
    t(`slots.${meal.slot}`),
    ...(eaten ? [t("today.meal.eaten")] : []),
    ...(recipe.source === "generated" ? [t("today.meal.generated")] : []),
    ...(showsAiTranslated(recipe, lang) ? [t("today.meal.aiTranslated")] : []),
  ];

  return (
    <article
      className={`flex flex-col overflow-hidden rounded-[20px] bg-white shadow-[0_1px_2px_rgba(42,31,26,.06),0_4px_16px_rgba(42,31,26,.06)] ${eaten ? "opacity-90" : ""}`}
    >
      <div
        aria-hidden="true"
        className={`flex h-28 items-center justify-center text-sm text-muted md:h-36 ${SLOT_TINT[meal.slot]}`}
      >
        {t("today.meal.photo")}
      </div>
      <div className="flex flex-col gap-1.5 px-4.5 pt-4 pb-3.5">
        <p className="text-xs font-bold tracking-wide text-muted uppercase">{labels.join(" · ")}</p>
        <h2 lang={textLang} className="font-display text-xl leading-tight font-extrabold">
          {recipe.names[lang]}
        </h2>
        <div className="flex flex-wrap gap-1.5">
          <span className="rounded-full bg-honey px-3 py-1 text-sm font-bold text-[#5a3f06]">
            {t("units.kcal", { value: n(totals.kcal) })}
          </span>
          <span className="rounded-full bg-honey px-3 py-1 text-sm font-bold text-[#5a3f06]">
            {t("today.meal.protein", { value: n(totals.proteinG) })}
          </span>
        </div>
        <IngredientList meal={meal} recipe={recipe} catalog={catalog} lookup={lookup} />
        <details className="group mt-1">
          <summary className="flex min-h-11 cursor-pointer items-center rounded-lg font-bold text-accent outline-accent outline-offset-2 focus-visible:outline-2">
            {t("today.meal.howTo")}
          </summary>
          <ol lang={textLang} className="ml-5 list-decimal space-y-1.5 pb-2">
            {recipe.steps[lang].map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
        </details>
        {actions}
      </div>
    </article>
  );
}
