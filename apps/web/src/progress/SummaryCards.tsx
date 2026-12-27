import { useTranslation } from "react-i18next";
import { formatNumber, formatSigned } from "../format";
import { dateOf } from "../today/day";
import { card } from "../styles";
import type { ProgressSummary } from "./summary";

function Card(props: { label: string; value: string; detail?: string; wide?: boolean }) {
  return (
    <div className={`${card} ${props.wide ? "col-span-2 sm:col-span-1" : ""}`}>
      <dt className="text-sm text-muted">{props.label}</dt>
      <dd className="font-display text-2xl font-extrabold md:text-3xl">{props.value}</dd>
      {props.detail && <dd className="text-sm text-muted">{props.detail}</dd>}
    </div>
  );
}

/** The 7-day average, the trend against the estimate, and the next target update. */
export function SummaryCards({ summary }: { summary: ProgressSummary }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { averageKg, recentCount, trendKg, expectedKg, nextUpdate } = summary;
  const none = t("progress.summary.none");
  const kg = (value: string) => t("progress.kg", { value });
  return (
    <dl
      aria-label={t("progress.summary.label")}
      className="grid grid-cols-2 gap-3.5 sm:grid-cols-3"
    >
      <Card
        label={t("progress.average")}
        value={averageKg === null ? none : kg(formatNumber(averageKg, lang, 1))}
        detail={t("progress.summary.weighIns", { count: recentCount })}
      />
      <Card
        label={t("progress.summary.trend")}
        value={trendKg === null ? none : kg(formatSigned(trendKg, lang, 1))}
        {...(expectedKg === null
          ? {}
          : { detail: t("progress.summary.expected", { kg: formatSigned(expectedKg, lang, 2) }) })}
      />
      <Card
        wide
        label={t("progress.summary.next")}
        value={
          nextUpdate === null
            ? t("progress.summary.withPlan")
            : new Intl.DateTimeFormat(lang, {
                weekday: "short",
                day: "numeric",
                month: "short",
                timeZone: "UTC",
              }).format(dateOf(nextUpdate))
        }
        detail={t("progress.summary.uses")}
      />
    </dl>
  );
}
