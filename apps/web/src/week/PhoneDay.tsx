import type { DayPlan, NutritionLookup, Recipe } from "@ruokarytmi/core";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { formatNumber } from "../format";
import { pickLanguage } from "../language";
import { mealTotals, textLanguage } from "../today/meal";
import { batchPart } from "./week";

/** The phone's chosen day: its meals with each meal's kcal. */
export function PhoneDay(props: {
  day: DayPlan;
  title: string;
  recipes: ReadonlyMap<string, Recipe>;
  lookup: NutritionLookup;
}) {
  const { day, title, recipes, lookup } = props;
  const { t, i18n } = useTranslation();
  const lang = pickLanguage(i18n.language, []);
  const n = (v: number) => formatNumber(v, i18n.language);
  return (
    <section
      aria-label={title}
      className="rounded-[20px] bg-white px-4 pt-1.5 pb-2.5 shadow-[0_1px_2px_rgba(42,31,26,.06),0_4px_16px_rgba(42,31,26,.06)]"
    >
      <div className="flex items-baseline justify-between py-2">
        <h2 className="font-display text-lg font-extrabold">
          <Link
            to={`/today?date=${day.date}`}
            className="rounded outline-accent outline-offset-2 hover:underline focus-visible:outline-2"
          >
            {title}
          </Link>
        </h2>
        <span className="font-extrabold">{t("units.kcal", { value: n(day.totals.kcal) })}</span>
      </div>
      <ul>
        {day.meals.map((meal, i) => {
          const recipe = recipes.get(meal.recipeId);
          const part = batchPart(day, meal.batchWith);
          return (
            <li
              key={`${String(i)}-${meal.recipeId}`}
              className="flex min-h-16 items-center gap-3 border-t border-[#f1e9df] py-1.5"
            >
              <span aria-hidden="true" className="size-14 flex-none rounded-xl bg-[#f1e6d8]" />
              <span>
                <span className="block text-[10px] font-bold tracking-wide text-muted uppercase">
                  {t(`slots.${meal.slot}`)}
                  {part && ` · ${t("week.batch", { part })}`}
                </span>
                <span lang={recipe && textLanguage(recipe, lang)}>
                  {recipe?.names[lang] ?? t("today.meal.removed")}
                </span>
              </span>
              {recipe && (
                <span className="ml-auto font-bold whitespace-nowrap text-muted">
                  {t("units.kcal", { value: n(mealTotals(meal, recipe, lookup).kcal) })}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
