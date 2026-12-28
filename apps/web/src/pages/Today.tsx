import { useMemo, useState } from "react";
import { Button } from "react-aria-components";
import { useTranslation } from "react-i18next";
import { Link, useLoaderData, useRevalidator } from "react-router";
import { type PlanRecord, storage } from "../storage";
import { catalog, nutritionLookup } from "@ruokarytmi/fooddb";
import { generateForSwap } from "../ai/plan";
import { PlanningDialog } from "../ai/PlanningDialog";
import { EmptySlotsNotice } from "../food/EmptySlotsNotice";
import { emptySlotsOn } from "../food/emptySlots";
import { pickLanguage } from "../language";
import { dateOf, findDay, isoWeek, neighbours } from "../today/day";
import { planSevenDays, type TodayData } from "../today/data";
import { applySwap, fixedOf, planContext, setFixed } from "../today/actions";
import { MealActions } from "../today/MealActions";
import { MealCard } from "../today/MealCard";
import { RemovedMeal } from "../today/RemovedMeal";
import { TargetsCard } from "../today/TargetsCard";
import { TodayFooter } from "../today/TodayFooter";

export { todayLoader } from "../today/data";

const CATALOG = new Map(catalog.map((i) => [i.key, i]));

const button =
  "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-line bg-white px-4 font-bold outline-accent outline-offset-2 focus-visible:outline-2";

/** The day's plan (D5): targets, meals and the actions people take during the day. */
export function Today() {
  const { t, i18n } = useTranslation();
  const data = useLoaderData<TodayData>();
  const revalidator = useRevalidator();
  const [failed, setFailed] = useState(false);
  const [planning, setPlanning] = useState(false);
  const ref = findDay(data.plans, data.date);
  const ctx = useMemo(
    () =>
      data.targets && data.settings
        ? planContext(data.targets, data.settings, data.recipes, nutritionLookup)
        : null,
    [data.targets, data.settings, data.recipes],
  );
  const lang = pickLanguage(i18n.language, []);

  /** Saves a changed plan record, then reloads the page data. */
  const save = (record: PlanRecord) => {
    setFailed(false);
    storage
      .put("plans", record)
      .then(() => revalidator.revalidate())
      .catch(() => {
        setFailed(true);
      });
  };
  // A day with a removed recipe is a past one; its other meals can't be solved again.
  const hasRemoved = ref?.day.meals.some((m) => !data.recipes.some((r) => r.id === m.recipeId));
  const { previous, next } = neighbours(data.plans, data.date);
  const when = dateOf(data.date);
  const weekday = (d: string, style: "long" | "short") =>
    new Intl.DateTimeFormat(i18n.language, { weekday: style, timeZone: "UTC" }).format(dateOf(d));
  const title = data.date === data.today ? t("page.today") : weekday(data.date, "long");
  const dateLine = t("today.dateLine", {
    date: new Intl.DateTimeFormat(i18n.language, {
      weekday: "long",
      day: "numeric",
      month: "long",
      timeZone: "UTC",
    }).format(when),
    week: isoWeek(data.date),
  });

  const planFromDate = async () => {
    await planSevenDays(data.date, data.pickable, lang);
    await revalidator.revalidate();
  };

  return (
    <div className="flex flex-col gap-5">
      <PlanningDialog isOpen={planning} />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted">{dateLine}</p>
          <h1 className="font-display text-3xl font-extrabold md:text-4xl">{title}</h1>
        </div>
        <nav aria-label={t("today.nav.label")} className="flex gap-2">
          {previous && (
            <Link to={`/today?date=${previous}`} className={button}>
              <span aria-hidden="true">‹</span>
              <span className="sr-only">{t("today.nav.previous")}</span>
              {weekday(previous, "short")}
            </Link>
          )}
          {next && (
            <Link to={`/today?date=${next}`} className={button}>
              <span className="sr-only">{t("today.nav.next")}</span>
              {weekday(next, "short")}
              <span aria-hidden="true">›</span>
            </Link>
          )}
        </nav>
      </div>
      {ref && data.targets ? (
        <>
          <EmptySlotsNotice
            slots={emptySlotsOn(ref.record.plan, ref.day)}
            all={ref.day.meals.length === 0}
            link
          />
          <TargetsCard day={ref.day} targets={data.targets} />
          <section aria-label={t("today.meals")} className="grid gap-4.5 md:grid-cols-2">
            {ref.day.meals.map((meal, i) => {
              const recipe = data.recipes.find((r) => r.id === meal.recipeId);
              const fixed = fixedOf(ref.record, ref.day.date);
              if (!recipe) {
                return <RemovedMeal key={i} meal={meal} eaten={fixed.eaten.includes(i)} />;
              }
              const date = ref.day.date;
              return (
                <MealCard
                  key={`${String(i)}-${meal.recipeId}`}
                  meal={meal}
                  recipe={recipe}
                  catalog={CATALOG}
                  lookup={nutritionLookup}
                  eaten={fixed.eaten.includes(i)}
                  actions={
                    <MealActions
                      day={ref.day}
                      mealIndex={i}
                      fixed={fixed}
                      ctx={hasRemoved ? null : ctx}
                      recipe={recipe}
                      mealName={recipe.names[lang]}
                      saved={data.saved.some((r) => r.id === recipe.id)}
                      onEaten={(on) => {
                        save(setFixed(ref.record, date, "eaten", i, on));
                      }}
                      onLocked={(on) => {
                        save(setFixed(ref.record, date, "locked", i, on));
                      }}
                      onSwap={(chosen) => {
                        if (ctx) save(applySwap(ref.record, ref.dayIndex, i, chosen, ctx));
                      }}
                      suggest={async () => {
                        if (!data.settings) return null;
                        const found = await generateForSwap(ref.record, meal.slot, {
                          exclusions: data.settings.exclusions,
                          recipes: data.recipes,
                          lang,
                          seed: Math.floor(Math.random() * 2 ** 32),
                        });
                        await revalidator.revalidate();
                        return found;
                      }}
                      onSave={() => {
                        storage
                          .put("savedRecipes", recipe)
                          .then(() => revalidator.revalidate())
                          .catch(() => {
                            setFailed(true);
                          });
                      }}
                    />
                  }
                />
              );
            })}
          </section>
        </>
      ) : (
        <section className="flex flex-col items-start gap-3 rounded-[20px] bg-white p-5">
          <h2 className="font-display text-xl font-extrabold">{t("today.empty.title")}</h2>
          <p className="text-muted">{t("today.empty.text")}</p>
          {data.targets && data.settings && (
            <Button
              onPress={() => {
                setFailed(false);
                setPlanning(true);
                planFromDate()
                  .catch(() => {
                    setFailed(true);
                  })
                  .finally(() => {
                    setPlanning(false);
                  });
              }}
              isDisabled={planning}
              className="min-h-11 rounded-full bg-accent px-5 font-bold text-white outline-accent outline-offset-2 focus-visible:outline-2"
            >
              {t("today.empty.plan")}
            </Button>
          )}
          {failed && (
            <p role="alert" className="font-bold text-accent">
              {t("data.failed")}
            </p>
          )}
        </section>
      )}
      {failed && ref && (
        <p role="alert" className="font-bold text-accent">
          {t("data.failed")}
        </p>
      )}
      <TodayFooter />
    </div>
  );
}
