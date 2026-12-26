import { DAY_TOLERANCE, type DailyTargets, type DayPlan } from "@ruokarytmi/core";
import { useTranslation } from "react-i18next";
import { formatDiffPct, formatNumber, formatSigned } from "../format";
import { dayCheck } from "./day";

function Tile({ label, planned, target }: { label: string; planned: string; target: string }) {
  return (
    <div className="rounded-2xl bg-ground px-3.5 py-3">
      <div className="text-sm text-muted">{label}</div>
      <div className="text-xl font-extrabold">
        {planned} <span className="text-sm font-normal text-muted">/ {target}</span>
      </div>
    </div>
  );
}

/** The day's planned kcal and macros against the targets, with the status line (D5). */
export function TargetsCard({ day, targets }: { day: DayPlan; targets: DailyTargets }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const n = (v: number) => formatNumber(v, lang);
  const check = dayCheck(day, targets);
  const onTarget = day.status.kind === "onTarget";
  const diffs = t("today.card.diffs", {
    kcal: formatDiffPct(check.kcalDiffPct, lang),
    protein: formatSigned(check.proteinDiffG, lang),
  });
  const share = Math.min(100, (day.totals.kcal / targets.kcal) * 100);
  return (
    <section
      aria-label={t("today.card.label")}
      className="flex flex-wrap items-center gap-x-7 gap-y-5 rounded-[20px] bg-white p-5 shadow-[0_1px_2px_rgba(42,31,26,.06),0_4px_16px_rgba(42,31,26,.06)]"
    >
      <div className="min-w-0 flex-[1_1_16rem]">
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="font-display text-4xl font-extrabold">{n(day.totals.kcal)}</span>
          <span className="text-muted">{t("today.card.planned", { target: n(targets.kcal) })}</span>
        </div>
        <div className="mt-2 h-2.5 overflow-hidden rounded-md bg-[#f1e6d8]" aria-hidden="true">
          <div
            className={`h-full ${onTarget ? "bg-accent" : "bg-[#b8860b]"}`}
            style={{ width: `${String(share)}%` }}
          />
        </div>
        <p
          data-testid="day-status"
          className={`mt-2 font-bold ${onTarget ? "" : "inline-block rounded-full bg-honey px-3 py-0.5 text-[#5a3f06]"}`}
        >
          {onTarget ? t("today.card.onTarget", { diffs }) : t("today.card.gap", { diffs })}
        </p>
        <p className="mt-0.5 text-sm text-muted">
          {t("today.card.limits", {
            kcal: formatNumber(DAY_TOLERANCE.kcalShare * 100, lang),
            protein: n(DAY_TOLERANCE.proteinG),
          })}
        </p>
      </div>
      <div className="grid min-w-0 flex-[2_1_22rem] grid-cols-3 gap-2.5">
        <Tile
          label={t("today.card.protein")}
          planned={n(day.totals.proteinG)}
          target={t("units.g", { value: n(targets.proteinG) })}
        />
        <Tile
          label={t("today.card.fat")}
          planned={n(day.totals.fatG)}
          target={t("units.g", { value: n(targets.fatG) })}
        />
        <Tile
          label={t("today.card.carbs")}
          planned={n(day.totals.carbG)}
          target={t("units.g", { value: n(targets.carbG) })}
        />
      </div>
    </section>
  );
}
