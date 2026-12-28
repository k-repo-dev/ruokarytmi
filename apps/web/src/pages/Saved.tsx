import { nutritionLookup } from "@ruokarytmi/fooddb";
import { useTranslation } from "react-i18next";
import { Link, useLoaderData } from "react-router";
import { formatNumber } from "../format";
import { pickLanguage } from "../language";
import { baseMeal, type SavedData } from "../saved/saved";
import { card } from "../styles";
import { mealTotals, textLanguage } from "../today/meal";

export { savedLoader } from "../saved/saved";

/** The saved recipes (D11), each linking to its detail page. */
export function Saved() {
  const { t, i18n } = useTranslation();
  const lang = pickLanguage(i18n.language, []);
  const { recipes } = useLoaderData<SavedData>();
  const n = (v: number) => formatNumber(v, i18n.language);
  return (
    <div className="flex flex-col gap-5">
      <h1 className="font-display text-3xl font-extrabold md:text-4xl">{t("page.saved")}</h1>
      {recipes.length === 0 ? (
        <section className={`${card} flex flex-col gap-2`}>
          <h2 className="font-display text-xl font-extrabold">{t("saved.empty.title")}</h2>
          <p>{t("saved.empty.text")}</p>
        </section>
      ) : (
        <>
          <p className="text-muted">{t("saved.intro")}</p>
          <ul className="grid gap-4.5 md:grid-cols-2">
            {recipes.map((recipe) => {
              const totals = mealTotals(baseMeal(recipe), recipe, nutritionLookup);
              return (
                <li key={recipe.id}>
                  <Link
                    to={`/saved/${encodeURIComponent(recipe.id)}`}
                    className={`${card} flex flex-col gap-1 outline-accent outline-offset-2 focus-visible:outline-2`}
                  >
                    <span className="text-xs font-bold tracking-wide text-muted uppercase">
                      {[
                        ...recipe.slots.map((s) => t(`slots.${s}`)),
                        ...(recipe.source === "generated" ? [t("today.meal.generated")] : []),
                      ].join(" · ")}
                    </span>
                    <span
                      lang={textLanguage(recipe, lang)}
                      className="font-display text-xl font-extrabold"
                    >
                      {recipe.names[lang]}
                    </span>
                    <span className="text-sm text-muted">
                      {t("units.kcal", { value: n(totals.kcal) })} ·{" "}
                      {t("today.meal.protein", { value: n(totals.proteinG) })}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
