import { recipeTags } from "@ruokarytmi/core";
import { catalog, nutritionLookup } from "@ruokarytmi/fooddb";
import { useState } from "react";
import { Button } from "react-aria-components";
import { useTranslation } from "react-i18next";
import { Link, useLoaderData, useNavigate, useParams } from "react-router";
import { formatNumber } from "../format";
import { pickLanguage } from "../language";
import { baseMeal, type SavedData, usedFromToday } from "../saved/saved";
import { storage } from "../storage";
import { card, secondary } from "../styles";
import { IngredientList } from "../today/IngredientList";
import { mealTotals, showsAiTranslated, textLanguage } from "../today/meal";
import { ConfirmDialog } from "../week/ConfirmDialog";

const CATALOG = new Map(catalog.map((i) => [i.key, i]));

/** One saved recipe: labels, base amounts, steps and remove (D11). */
export function SavedRecipe() {
  const { t, i18n } = useTranslation();
  const lang = pickLanguage(i18n.language, []);
  const { id } = useParams();
  const { recipes, plans, today } = useLoaderData<SavedData>();
  const navigate = useNavigate();
  const [asking, setAsking] = useState(false);
  const [failed, setFailed] = useState(false);
  const recipe = recipes.find((r) => r.id === id);
  const n = (v: number) => formatNumber(v, i18n.language);
  const back = (
    <Link to="/saved" className="self-start font-bold text-accent underline">
      {t("saved.back")}
    </Link>
  );
  if (!recipe) {
    return (
      <div className="flex flex-col gap-5">
        <h1 className="font-display text-3xl font-extrabold">{t("saved.missing")}</h1>
        {back}
      </div>
    );
  }

  const textLang = textLanguage(recipe, lang);
  const meal = baseMeal(recipe);
  const totals = mealTotals(meal, recipe, nutritionLookup);
  const tags = recipeTags(recipe, nutritionLookup);
  const labels = [
    ...recipe.slots.map((s) => t(`slots.${s}`)),
    ...(recipe.source === "generated" ? [t("today.meal.generated")] : []),
    ...(showsAiTranslated(recipe, lang) ? [t("today.meal.aiTranslated")] : []),
    ...(tags.vegan ? [t("saved.vegan")] : tags.vegetarian ? [t("saved.vegetarian")] : []),
  ];
  const remove = () => {
    setFailed(false);
    storage
      .remove("savedRecipes", recipe.id)
      .then(() => navigate("/saved", { replace: true }))
      .catch(() => {
        setFailed(true);
      });
  };

  return (
    <div className="flex flex-col gap-5">
      {back}
      <div className="flex flex-col gap-1.5">
        <h1 lang={textLang} className="font-display text-3xl font-extrabold md:text-4xl">
          {recipe.names[lang]}
        </h1>
        <ul aria-label={t("saved.labels")} className="flex flex-wrap gap-1.5">
          {labels.map((label) => (
            <li
              key={label}
              className="rounded-full bg-honey px-3 py-1 text-sm font-bold text-[#5a3f06]"
            >
              {label}
            </li>
          ))}
        </ul>
        <p className="font-bold">
          {tags.allergens.length > 0
            ? t("saved.contains", {
                allergens: tags.allergens.map((a) => t(`allergens.${a}`)).join(", "),
              })
            : t("saved.containsNone")}
        </p>
        <p className="text-sm text-muted">{t("today.footer.mayContain")}</p>
      </div>
      <section className={card} aria-labelledby="ingredients">
        <h2 id="ingredients" className="font-display text-xl font-extrabold">
          {t("today.meal.ingredients")}
        </h2>
        <p className="text-sm text-muted">
          {t("saved.base", { kcal: n(totals.kcal), protein: n(totals.proteinG) })}
        </p>
        <IngredientList meal={meal} recipe={recipe} catalog={CATALOG} lookup={nutritionLookup} />
      </section>
      <section className={card} aria-labelledby="steps">
        <h2 id="steps" className="mb-1.5 font-display text-xl font-extrabold">
          {t("saved.steps")}
        </h2>
        <ol lang={textLang} className="ml-5 list-decimal space-y-1.5">
          {recipe.steps[lang].map((step, i) => (
            <li key={i}>{step}</li>
          ))}
        </ol>
      </section>
      {usedFromToday(plans, recipe.id, today) ? (
        <p className="text-muted">{t("saved.inPlan")}</p>
      ) : (
        <Button
          className={`${secondary} self-start`}
          onPress={() => {
            setAsking(true);
          }}
        >
          {t("saved.remove")}
        </Button>
      )}
      {failed && (
        <p role="alert" className="font-bold text-accent">
          {t("data.failed")}
        </p>
      )}
      <ConfirmDialog
        isOpen={asking}
        onOpenChange={setAsking}
        title={t("saved.removeTitle")}
        confirm={t("saved.remove")}
        cancel={t("common.cancel")}
        onConfirm={remove}
      >
        <p>{t("saved.removeText", { name: recipe.names[lang] })}</p>
      </ConfirmDialog>
    </div>
  );
}
