import type { GoalPercent, Profile } from "@ruokarytmi/core";
import { useTranslation } from "react-i18next";
import { formatGoal, formatNumber } from "../format";
import { estimate } from "./goal";

function Row({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div
      className={`flex justify-between gap-3 border-t border-line py-2 ${strong ? "font-extrabold" : ""}`}
    >
      <dt>{label}</dt>
      <dd className="whitespace-nowrap">{value}</dd>
    </div>
  );
}

/** "Your daily estimate" (mockup): energy use, the target and macros, live as the user picks. */
export function EstimatePanel({
  profile,
  goal,
  firstWeek,
}: {
  profile: Profile;
  goal: GoalPercent | null;
  firstWeek: GoalPercent | null;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const kcal = (n: number) => t("units.kcal", { value: formatNumber(n, lang) });
  const grams = (n: number) => t("units.g", { value: formatNumber(n, lang) });
  const e = estimate(profile, goal ?? 0);
  const first = firstWeek !== null && firstWeek !== goal ? estimate(profile, firstWeek) : null;
  return (
    <aside
      aria-labelledby="estimate-title"
      className="rounded-2xl bg-white p-5 shadow-[0_1px_2px_rgba(42,31,26,.06),0_4px_16px_rgba(42,31,26,.06)]"
    >
      <h2 id="estimate-title" className="mb-1.5 font-display text-lg font-extrabold">
        {t("onboarding.estimate.title")}
      </h2>
      <dl aria-live="polite">
        <Row label={t("onboarding.estimate.resting")} value={kcal(e.bmrKcal)} />
        <Row
          label={t("onboarding.estimate.active", {
            factor: formatNumber(e.activityFactor, lang, 2),
          })}
          value={kcal(e.tdeeKcal)}
        />
        {goal === null ? (
          <Row label={t("onboarding.estimate.targetPending")} value="–" strong />
        ) : (
          <>
            <Row
              label={t("onboarding.estimate.target", { goal: formatGoal(goal, lang) })}
              value={kcal(e.targetKcal)}
              strong
            />
            {e.macros && (
              <>
                <Row
                  label={t("onboarding.estimate.protein", {
                    perKg: formatNumber(e.proteinGPerKg, lang, 1),
                  })}
                  value={grams(e.macros.proteinG)}
                />
                <Row label={t("onboarding.estimate.fat")} value={grams(e.macros.fatG)} />
                <Row label={t("onboarding.estimate.carbs")} value={grams(e.macros.carbG)} />
              </>
            )}
            {first && firstWeek !== null && (
              <Row
                label={t("onboarding.estimate.firstWeek", { goal: formatGoal(firstWeek, lang) })}
                value={kcal(first.targetKcal)}
              />
            )}
          </>
        )}
      </dl>
      <p className="mt-2.5 text-sm text-muted">{t("onboarding.estimate.note")}</p>
    </aside>
  );
}
