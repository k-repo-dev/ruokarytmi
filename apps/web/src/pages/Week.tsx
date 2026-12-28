import { type Recipe, VISITOR_LIMIT } from "@ruokarytmi/core";
import { nutritionLookup } from "@ruokarytmi/fooddb";
import { useMemo, useState } from "react";
import {
  Button,
  CheckboxButton,
  CheckboxField,
  ToggleButton,
  ToggleButtonGroup,
} from "react-aria-components";
import { useTranslation } from "react-i18next";
import { Link, useLoaderData, useRevalidator } from "react-router";
import { generatedToday } from "../ai/generations";
import { planWithGenerated } from "../ai/plan";
import { PlanningDialog } from "../ai/PlanningDialog";
import { EmptySlotsNotice } from "../food/EmptySlotsNotice";
import { formatNumber } from "../format";
import { pickLanguage } from "../language";
import { planSevenDays, type TodayData } from "../today/data";
import { type SettingsRecord, storage } from "../storage";
import { dateOf, findDay, isoWeek } from "../today/day";
import { ConfirmDialog } from "../week/ConfirmDialog";
import { DayCard } from "../week/DayCard";
import { GapBanner } from "../week/GapBanner";
import { PhoneDay } from "../week/PhoneDay";
import { chosenDay, keptMeals, replanFrom, replanRecord } from "../week/week";

const shape =
  "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border px-4 font-bold outline-accent outline-offset-2 focus-visible:outline-2 data-[disabled]:opacity-60";
const button = `${shape} border-line bg-white`;
const primary = `${shape} border-accent bg-accent text-white`;

/** The 7-day plan at a glance (P7, P9): the plan that holds today. */
export function Week() {
  const { t, i18n } = useTranslation();
  const data = useLoaderData<TodayData>();
  const revalidator = useRevalidator();
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [planning, setPlanning] = useState(false);
  const ref = findDay(data.plans, data.date);
  const record = ref?.record;
  const recipes = useMemo(() => new Map(data.recipes.map((r) => [r.id, r])), [data.recipes]);
  const [picked, setPicked] = useState(data.date);
  const [confirmNew, setConfirmNew] = useState(false);
  const [askBatch, setAskBatch] = useState<SettingsRecord | null>(null);
  const lang = i18n.language;
  const format = (date: string, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(lang, { ...options, timeZone: "UTC" }).format(dateOf(date));
  const shortTitle = (date: string) =>
    t("week.dayShort", {
      weekday: format(date, { weekday: "short" }),
      day: format(date, { day: "numeric" }),
    });
  const longTitle = (date: string) =>
    t("week.dayLong", {
      weekday: format(date, { weekday: "long" }),
      day: format(date, { day: "numeric" }),
    });

  const run = (action: () => Promise<void>, plans = false) => {
    setFailed(false);
    setBusy(true);
    setPlanning(plans);
    action()
      .then(() => revalidator.revalidate())
      .catch(() => {
        setFailed(true);
      })
      .finally(() => {
        setBusy(false);
        setPlanning(false);
      });
  };

  if (!record) {
    return (
      <div className="flex flex-col gap-5">
        <PlanningDialog isOpen={planning} />
        <h1 className="font-display text-3xl font-extrabold md:text-4xl">{t("page.week")}</h1>
        <section className="flex flex-col items-start gap-3 rounded-[20px] bg-white p-5">
          <h2 className="font-display text-xl font-extrabold">{t("week.empty.title")}</h2>
          <p>{t("week.empty.text")}</p>
          <Button
            className={primary}
            isDisabled={busy}
            onPress={() => {
              run(() => planSevenDays(data.date, data.pickable, pickLanguage(lang, [])), true);
            }}
          >
            {t("today.empty.plan")}
          </Button>
          {failed && (
            <p role="alert" className="font-bold text-accent">
              {t("data.failed")}
            </p>
          )}
        </section>
      </div>
    );
  }

  const generated = generatedToday();
  const days = record.plan.days;
  const first = days[0]?.date ?? record.weekStart;
  const last = days.at(-1)?.date ?? record.weekStart;
  const range = new Intl.DateTimeFormat(lang, {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).formatRange(dateOf(first), dateOf(last));
  const chosen = chosenDay(record, picked);
  const from = replanFrom(record, data.today);
  const formatRange = (a: string, b: string) =>
    a === b
      ? format(a, { day: "numeric", month: "long" })
      : new Intl.DateTimeFormat(lang, {
          day: "numeric",
          month: "long",
          timeZone: "UTC",
        }).formatRange(dateOf(a), dateOf(b));

  /** Re-plans from today; only New plan asks for generated recipes, a changed setting doesn't. */
  const replan = (settings: SettingsRecord | undefined, generate: boolean) => {
    const { targets } = data;
    if (!from || !targets || !settings) return;
    const seed = Math.floor(Math.random() * 2 ** 32);
    const make = (preferred: Record<string, Recipe>) =>
      replanRecord(record, {
        targets,
        settings,
        recipes: data.pickable,
        keptRecipes: data.recipes,
        preferred,
        lookup: nutritionLookup,
        seed,
        fromDate: from,
      });
    run(async () => {
      const plan = generate
        ? await planWithGenerated(make, from, {
            exclusions: settings.exclusions,
            recipes: data.recipes,
            lang: pickLanguage(lang, []),
            seed,
          })
        : make({});
      await storage.put("plans", plan);
    }, generate);
  };

  return (
    <div className="flex flex-col gap-5">
      <PlanningDialog isOpen={planning} />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted">
            {data.targets
              ? t("week.summary", {
                  range,
                  kcal: formatNumber(data.targets.kcal, lang),
                  protein: formatNumber(data.targets.proteinG, lang),
                })
              : range}
          </p>
          <h1 className="font-display text-3xl font-extrabold md:text-4xl">
            {t("week.title", { week: isoWeek(first) })}
          </h1>
          {generated !== null && (
            <p className="mt-1 text-sm text-muted">
              {t("week.generated", { used: generated, limit: VISITOR_LIMIT })}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {data.settings && (
            <CheckboxField
              isSelected={data.settings.batchCooking}
              isDisabled={busy}
              onChange={(on) => {
                const { settings } = data;
                if (!settings) return;
                const next = { ...settings, batchCooking: on };
                run(async () => {
                  await storage.put("settings", next);
                  if (from) setAskBatch(next);
                });
              }}
            >
              <CheckboxButton className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg pr-1.5 font-bold outline-accent outline-offset-2 data-[focus-visible]:outline-2">
                {({ isSelected }) => (
                  <>
                    <span
                      aria-hidden="true"
                      className={`flex size-5.5 items-center justify-center rounded-md border-2 ${isSelected ? "border-accent bg-accent text-white" : "border-muted bg-white"}`}
                    >
                      {isSelected && (
                        <svg
                          viewBox="0 0 12 10"
                          className="size-3"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                        >
                          <path d="M1 5l3.5 3.5L11 1" />
                        </svg>
                      )}
                    </span>
                    {t("onboarding.food.batch")}
                  </>
                )}
              </CheckboxButton>
            </CheckboxField>
          )}
          <Button
            className={button}
            isDisabled={busy || !from || !data.targets || !data.settings}
            onPress={() => {
              setConfirmNew(true);
            }}
          >
            {t("week.newPlan.button")}
          </Button>
          <Link to={`/shopping?from=${first}&to=${last}`} className={primary}>
            {t("week.shopping")}
          </Link>
        </div>
      </div>
      {failed && (
        <p role="alert" className="font-bold text-accent">
          {t("data.failed")}
        </p>
      )}

      <EmptySlotsNotice
        slots={record.plan.emptySlots}
        all={days.every((d) => d.meals.length === 0)}
        link
      />

      <div className="hidden flex-col gap-2.5 lg:flex">
        {days.map((day) => (
          <GapBanner key={day.date} day={day} title={longTitle(day.date)} />
        ))}
      </div>

      <section aria-label={t("week.days")} className="hidden grid-cols-7 gap-2.5 lg:grid">
        {days.map((day) => (
          <DayCard
            key={day.date}
            day={day}
            title={shortTitle(day.date)}
            isToday={day.date === data.today}
            recipes={recipes}
          />
        ))}
      </section>

      <div className="flex flex-col gap-3.5 lg:hidden">
        <ToggleButtonGroup
          aria-label={t("week.days")}
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={chosen ? [chosen.date] : []}
          onSelectionChange={(keys) => {
            const [key] = [...keys];
            if (typeof key === "string") setPicked(key);
          }}
          className="flex gap-1.5 overflow-x-auto pb-0.5"
        >
          {days.map((day) => (
            <ToggleButton
              key={day.date}
              id={day.date}
              aria-label={longTitle(day.date)}
              className="flex min-h-14 min-w-12 flex-col items-center justify-center rounded-2xl border border-line bg-white px-2 font-bold outline-accent outline-offset-2 focus-visible:outline-2 data-[selected]:border-accent data-[selected]:bg-accent data-[selected]:text-white"
            >
              <span className="text-xs">{format(day.date, { weekday: "short" })}</span>
              <span>{format(day.date, { day: "numeric" })}</span>
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
        {chosen && <GapBanner day={chosen} title={longTitle(chosen.date)} />}
        {chosen && (
          <PhoneDay
            day={chosen}
            title={longTitle(chosen.date)}
            recipes={recipes}
            lookup={nutritionLookup}
          />
        )}
      </div>

      {from && (
        <ConfirmDialog
          isOpen={confirmNew}
          onOpenChange={setConfirmNew}
          title={t("week.newPlan.title")}
          confirm={t("week.newPlan.confirm")}
          cancel={t("common.cancel")}
          onConfirm={() => {
            replan(data.settings, true);
          }}
        >
          <p>{t("week.newPlan.changes", { range: formatRange(from, last) })}</p>
          <p>
            {keptMeals(record, from) > 0
              ? t("week.newPlan.kept", { count: keptMeals(record, from) })
              : t("week.newPlan.noneKept")}
          </p>
          {from > first && <p>{t("week.newPlan.earlier")}</p>}
        </ConfirmDialog>
      )}

      {from && (
        <ConfirmDialog
          isOpen={askBatch !== null}
          onOpenChange={(open) => {
            if (!open) setAskBatch(null);
          }}
          title={t("week.batchCooking.title")}
          confirm={t("week.batchCooking.confirm")}
          cancel={t("week.batchCooking.keep")}
          onConfirm={() => {
            if (askBatch) replan(askBatch, false);
          }}
        >
          <p>{askBatch?.batchCooking ? t("week.batchCooking.on") : t("week.batchCooking.off")}</p>
          <p>{t("week.newPlan.changes", { range: formatRange(from, last) })}</p>
          <p>
            {keptMeals(record, from) > 0
              ? t("week.newPlan.kept", { count: keptMeals(record, from) })
              : t("week.newPlan.noneKept")}
          </p>
        </ConfirmDialog>
      )}
    </div>
  );
}
