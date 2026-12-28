import type { DayPlan, Recipe } from "@ruokarytmi/core";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { formatNumber } from "../format";
import { pickLanguage } from "../language";
import { textLanguage } from "../today/meal";
import { GapPill } from "./GapPill";
import { batchPart } from "./week";

/** One day of the desktop week grid, as in the mockup. */
export function DayCard(props: {
  day: DayPlan;
  title: string;
  isToday: boolean;
  recipes: ReadonlyMap<string, Recipe>;
}) {
  const { day, title, isToday, recipes } = props;
  const { t, i18n } = useTranslation();
  const lang = pickLanguage(i18n.language, []);
  const ring = isToday
    ? "ring-2 ring-accent"
    : day.status.kind === "gap"
      ? "ring-2 ring-[#e9b45a]"
      : "";
  return (
    <article
      className={`flex min-w-0 flex-col overflow-hidden rounded-[20px] bg-white shadow-[0_1px_2px_rgba(42,31,26,.06),0_4px_16px_rgba(42,31,26,.06)] ${ring}`}
    >
      <div
        aria-hidden="true"
        className="flex h-18 items-center justify-center bg-[#f1e6d8] text-xs text-muted"
      >
        {t("week.dinnerPhoto")}
      </div>
      <div className="flex flex-col px-3 pt-2.5 pb-3">
        <h2 className="font-display text-base font-extrabold">
          <Link
            to={`/today?date=${day.date}`}
            className="rounded outline-accent outline-offset-2 hover:underline focus-visible:outline-2"
          >
            {title}
          </Link>
        </h2>
        <p className="text-sm font-bold">
          {t("units.kcal", { value: formatNumber(day.totals.kcal, i18n.language) })}
        </p>
        <GapPill status={day.status} />
        <ul className="mt-1">
          {day.meals.map((meal, i) => {
            const recipe = recipes.get(meal.recipeId);
            const part = batchPart(day, meal.batchWith);
            return (
              <li
                key={`${String(i)}-${meal.recipeId}`}
                className="border-t border-[#f1e9df] py-2 text-sm leading-tight"
              >
                <span className="block text-[10px] font-bold tracking-wide text-muted uppercase">
                  {t(`slots.${meal.slot}`)}
                  {part && ` · ${t("week.batch", { part })}`}
                </span>
                <span lang={recipe && textLanguage(recipe, lang)}>
                  {recipe?.names[lang] ?? t("today.meal.removed")}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </article>
  );
}
