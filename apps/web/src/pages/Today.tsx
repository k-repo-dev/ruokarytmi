import { useTranslation } from "react-i18next";
import { useLoaderData } from "react-router";
import { formatNumber } from "../format";
import { weekTargets } from "../plan";
import { SINGLE_KEY, storage } from "../storage";
import { Placeholder } from "./Placeholder";

/** This week's targets from the saved profile and phase; null when one can't be read. */
export async function todayLoader() {
  const [profile, phase] = await Promise.all([
    storage.get("profile", SINGLE_KEY),
    storage.get("phase", SINGLE_KEY),
  ]);
  return { targets: profile && phase ? weekTargets(profile, phase) : null };
}

/** Today: for now the heading and this week's targets (#18); #19 builds the screen. */
export function Today() {
  const { t, i18n } = useTranslation();
  const { targets } = useLoaderData<typeof todayLoader>();
  const n = (value: number) => formatNumber(value, i18n.language);
  return (
    <>
      <Placeholder page="today" />
      {targets && (
        <p className="mt-3 text-lg" data-testid="today-targets">
          {t("today.targets", {
            kcal: n(targets.kcal),
            protein: n(targets.proteinG),
            fat: n(targets.fatG),
            carbs: n(targets.carbG),
          })}
        </p>
      )}
    </>
  );
}
