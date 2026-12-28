import type { PlannedMeal } from "@ruokarytmi/core";
import { useTranslation } from "react-i18next";
import { card } from "../styles";

/** A meal whose recipe was removed from the saved ones: only its slot is still known. */
export function RemovedMeal({ meal, eaten }: { meal: PlannedMeal; eaten: boolean }) {
  const { t } = useTranslation();
  const labels = [t(`slots.${meal.slot}`), ...(eaten ? [t("today.meal.eaten")] : [])];
  return (
    <article className={`${card} flex flex-col gap-1.5`}>
      <p className="text-xs font-bold tracking-wide text-muted uppercase">{labels.join(" · ")}</p>
      <h2 className="font-display text-xl font-extrabold">{t("today.meal.removed")}</h2>
    </article>
  );
}
