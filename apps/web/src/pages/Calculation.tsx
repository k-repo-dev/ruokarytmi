import {
  ACTIVITY_FACTOR,
  type ActivityLevel,
  bmrKcal,
  DEFAULT_PROTEIN_G_PER_KG,
  DEFICIT_FLOOR_KCAL,
  type FormulaSex,
  type Profile,
} from "@ruokarytmi/core";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { formatNumber, formatSigned } from "../format";
import { estimate } from "../onboarding/goal";
import { card } from "../styles";

const SEXES: FormulaSex[] = ["male", "female", "average"];
const LEVELS = Object.keys(ACTIVITY_FACTOR) as ActivityLevel[];

/** Reference case A (E11). */
const EXAMPLE: Profile = {
  sex: "male",
  ageYears: 30,
  heightCm: 180,
  weightKg: 80,
  activity: "moderate",
  goal: -5,
  pregnantOrBreastfeeding: false,
};

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={`${card} flex flex-col gap-2`}>
      <h2 className="font-display text-xl font-extrabold">{title}</h2>
      {children}
    </section>
  );
}

const Formula = ({ children }: { children: ReactNode }) => (
  <p className="rounded-xl bg-ground px-4 py-3 font-bold">{children}</p>
);

/** The formulas from #2 and #3 (E1–E10), with every number taken from the code that uses it. */
export function Calculation() {
  const { t, i18n } = useTranslation();
  const n = (v: number, decimals = 0) => formatNumber(v, i18n.language, decimals);
  const example = estimate(EXAMPLE, EXAMPLE.goal);
  const bySex = (value: (sex: FormulaSex) => string) => (
    <ul className="ml-5 list-disc">
      {SEXES.map((sex) => (
        <li key={sex}>
          {t(`onboarding.body.sexes.${sex}`)}: {value(sex)}
        </li>
      ))}
    </ul>
  );

  return (
    <div className="flex flex-col gap-5">
      <Link to="/about" className="self-start font-bold text-accent underline">
        {t("page.about")}
      </Link>
      <h1 className="font-display text-3xl font-extrabold md:text-4xl">{t("page.calculation")}</h1>
      <p>{t("calculation.intro")}</p>
      <Part title={t("calculation.resting.title")}>
        <p>{t("calculation.resting.text")}</p>
        <Formula>
          {t("calculation.resting.formula", { ten: n(10), height: n(6.25, 2), age: n(5) })}
        </Formula>
        <p>{t("calculation.resting.constant")}</p>
        {/* With zero weight, height and age, only the formula's constant is left. */}
        {bySex((sex) =>
          formatSigned(bmrKcal({ sex, ageYears: 0, weightKg: 0, heightCm: 0 }), i18n.language),
        )}
      </Part>
      <Part title={t("calculation.daily.title")}>
        <Formula>{t("calculation.daily.formula")}</Formula>
        <ul className="ml-5 list-disc">
          {LEVELS.map((level) => (
            <li key={level}>
              {t(`onboarding.body.activities.${level}.label`)}: × {n(ACTIVITY_FACTOR[level], 3)}
            </li>
          ))}
        </ul>
      </Part>
      <Part title={t("calculation.target.title")}>
        <Formula>{t("calculation.target.formula")}</Formula>
        <p>{t("calculation.target.text")}</p>
        <p>{t("calculation.target.floor")}</p>
        {bySex((sex) => t("units.kcal", { value: n(DEFICIT_FLOOR_KCAL[sex]) }))}
      </Part>
      <Part title={t("calculation.macros.title")}>
        <ul className="ml-5 flex list-disc flex-col gap-1.5">
          <li>
            {t("calculation.macros.protein", {
              deficit: n(DEFAULT_PROTEIN_G_PER_KG.deficit, 1),
              maintenance: n(DEFAULT_PROTEIN_G_PER_KG.maintenance, 1),
              surplus: n(DEFAULT_PROTEIN_G_PER_KG.surplus, 1),
            })}
          </li>
          <li>{t("calculation.macros.bmi")}</li>
          <li>{t("calculation.macros.fat", { min: n(0.6, 1) })}</li>
          <li>{t("calculation.macros.carbs")}</li>
        </ul>
        <p>{t("calculation.macros.energy")}</p>
      </Part>
      <Part title={t("calculation.example.title")}>
        <p>{t("calculation.example.person")}</p>
        <ol className="ml-5 flex list-decimal flex-col gap-1.5" data-testid="example">
          <li>
            {t("calculation.resting.title")}: {t("units.kcal", { value: n(example.bmrKcal) })}
          </li>
          <li>
            {t("calculation.daily.title")}: {t("units.kcal", { value: n(example.tdeeKcal) })}
          </li>
          <li>
            {t("calculation.target.title")}: {t("units.kcal", { value: n(example.targetKcal) })}
          </li>
          {example.macros && (
            <li>
              {t("calculation.example.macros", {
                protein: n(example.macros.proteinG),
                fat: n(example.macros.fatG),
                carbs: n(example.macros.carbG),
              })}
            </li>
          )}
        </ol>
      </Part>
      <p className="text-muted">{t("calculation.limits")}</p>
    </div>
  );
}
