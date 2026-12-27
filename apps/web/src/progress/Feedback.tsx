import { DEFICIT_FLOOR_KCAL } from "@ruokarytmi/core";
import { useTranslation } from "react-i18next";
import { formatGoal, formatNumber } from "../format";
import { Note } from "../onboarding/fields";
import { allowedWeekGoal, weekGoal } from "../plan";
import { dateOf } from "../today/day";
import type { ProgressData } from "./data";
import type { ProgressSummary } from "./summary";

/** What the trend means, and what the last weekly update did (G3, G4, E8). */
export function Feedback({ data, summary }: { data: ProgressData; summary: ProgressSummary }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { profile, phase } = data;
  if (!profile || !phase) return null;
  const { verdict } = summary;
  const planned = weekGoal(phase);
  const goal = allowedWeekGoal(profile, phase);
  return (
    <div className="flex flex-col gap-3">
      <div role="note" data-testid="feedback">
        <Note tone={verdict === "close" || verdict === "noTrend" ? "info" : "warn"}>
          {t(`progress.feedback.${verdict}`)}
          {verdict !== "tooFast" && ` ${t("progress.feedback.stays")}`}
        </Note>
      </div>
      {phase.lastUpdate && (
        <p data-testid="last-update" className="text-sm text-muted">
          {t(`progress.update.${phase.lastUpdate.recomputed ? "recomputed" : "tooFewWeighIns"}`, {
            date: new Intl.DateTimeFormat(lang, { dateStyle: "medium", timeZone: "UTC" }).format(
              dateOf(phase.lastUpdate.date),
            ),
            kg: formatNumber(profile.profile.weightKg, lang, 1),
          })}
        </p>
      )}
      {planned < goal && (
        <p data-testid="floor" className="text-sm text-muted">
          {t("progress.update.floor", {
            goal: formatGoal(goal, lang),
            planned: formatGoal(planned, lang),
            kcal: formatNumber(DEFICIT_FLOOR_KCAL[profile.profile.sex], lang),
          })}
        </p>
      )}
    </div>
  );
}
