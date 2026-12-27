import type { WeighIn } from "@ruokarytmi/core";
import { useState } from "react";
import { ToggleButton, ToggleButtonGroup } from "react-aria-components";
import { useTranslation } from "react-i18next";
import { formatNumber } from "../format";
import { dateOf } from "../today/day";
import { chartData, type ChartData, dateLabels, dayCount, RANGES, weightTicks } from "./chart";
import { card } from "../styles";

const WIDTH = 720;
const HEIGHT = 270;
const PLOT = { left: 72, right: 700, top: 20, bottom: 215 };
/** The SVG scales with the page, so a phone needs larger text in its units. */
const label = "fill-muted text-[26px] md:text-[13px]";

/** The weight chart (G7): a time range and a hand-built SVG of it. `weighIns` oldest first. */
export function WeightChart({ weighIns, today }: { weighIns: WeighIn[]; today: string }) {
  const { t } = useTranslation();
  const [range, setRange] = useState<(typeof RANGES)[number]>("month");
  const data = chartData(weighIns, range, today);
  return (
    <section aria-labelledby="chart" className={`${card} flex flex-col gap-3`}>
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <h2 id="chart" className="font-display text-xl font-extrabold">
          {t("progress.weight")}
        </h2>
        <ToggleButtonGroup
          aria-label={t("progress.chart.range")}
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={[range]}
          onSelectionChange={(keys) => {
            const picked = RANGES.find((r) => keys.has(r));
            if (picked) setRange(picked);
          }}
          className="flex max-w-full flex-wrap gap-0.5 rounded-3xl bg-[#f1e6d8] p-1"
        >
          {RANGES.map((r) => (
            <ToggleButton
              key={r}
              id={r}
              className="min-h-11 rounded-full px-2.5 text-sm font-bold outline-accent outline-offset-2 focus-visible:outline-2 data-[selected]:bg-accent data-[selected]:text-white md:px-4"
            >
              {t(`progress.chart.ranges.${r}`)}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      </div>
      {data.dots.length === 0 ? (
        <p className="py-8 text-center text-muted">{t("progress.chart.empty")}</p>
      ) : (
        <>
          <Legend kind={data.kind} />
          <Plot data={data} />
        </>
      )}
      <p className="text-sm text-muted">{t("progress.chart.note")}</p>
    </section>
  );
}

function Legend({ kind }: { kind: ChartData["kind"] }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap gap-3.5 text-sm text-muted">
      {kind === "daily" && (
        <span className="flex items-center gap-1.5">
          <svg width="10" height="10" aria-hidden="true">
            <circle cx="5" cy="5" r="4" className="fill-[#8a7b70]" />
          </svg>
          {t("progress.chart.weighIn")}
        </span>
      )}
      <span className="flex items-center gap-1.5">
        <svg width="18" height="10" aria-hidden="true">
          <line x1="0" y1="5" x2="18" y2="5" className="stroke-accent" strokeWidth="4" />
        </svg>
        {t(kind === "daily" ? "progress.average" : "progress.chart.weekly")}
      </span>
    </div>
  );
}

function Plot({ data }: { data: ChartData }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { dots, line, kind } = data;
  const from = dots[0];
  const to = dots.at(-1);
  if (!from || !to) return null;

  const days = dayCount(from.date, to.date);
  const x = (date: string) =>
    days === 0
      ? (PLOT.left + PLOT.right) / 2
      : PLOT.left + 10 + ((PLOT.right - PLOT.left - 20) * dayCount(from.date, date)) / days;
  const ticks = weightTicks([...dots, ...line].map((p) => p.kg));
  const low = ticks[0] ?? 0;
  const high = ticks.at(-1) ?? low + 1;
  const y = (kg: number) => PLOT.bottom - ((PLOT.bottom - PLOT.top) * (kg - low)) / (high - low);
  const format = (date: string, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(lang, { ...options, timeZone: "UTC" }).format(dateOf(date));
  const tickDate = (date: string) =>
    format(
      date,
      days > 365 ? { month: "short", year: "numeric" } : { day: "numeric", month: "short" },
    );
  const weight = (p: WeighIn) => ({
    kg: formatNumber(p.kg, lang, 1),
    date: format(p.date, { dateStyle: "long" }),
  });
  const summary = (key: "summaryWeighIns" | "summaryAverage" | "summaryWeekly", ps: WeighIn[]) => {
    const [a, b] = [ps[0], ps.at(-1)];
    if (!a || !b) return "";
    const [start, end] = [weight(a), weight(b)];
    return t(`progress.chart.${key}`, {
      from: start.kg,
      fromDate: start.date,
      to: end.kg,
      toDate: end.date,
    });
  };
  const description =
    kind === "weekly"
      ? summary("summaryWeekly", dots)
      : [summary("summaryWeighIns", dots), summary("summaryAverage", line)]
          .filter((s) => s !== "")
          .join(" ");
  const labels = dateLabels(from.date, to.date);

  return (
    <svg
      viewBox={`0 0 ${String(WIDTH)} ${String(HEIGHT)}`}
      role="img"
      aria-label={description}
      data-kind={kind}
      className="h-auto w-full"
    >
      {ticks.map((kg) => (
        <g key={kg}>
          <line x1={PLOT.left} x2={PLOT.right} y1={y(kg)} y2={y(kg)} className="stroke-[#f1e9df]" />
          <text x={PLOT.left - 8} y={y(kg)} dy="0.35em" textAnchor="end" className={label}>
            {formatNumber(kg, lang, 1)}
          </text>
        </g>
      ))}
      <polyline
        points={line.map((p) => `${String(x(p.date))},${String(y(p.kg))}`).join(" ")}
        fill="none"
        className="stroke-accent"
        strokeWidth="4"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {dots.map((p) => (
        <circle
          key={p.date}
          cx={x(p.date)}
          cy={y(p.kg)}
          r={kind === "daily" ? 4 : 5}
          className={kind === "daily" ? "fill-[#8a7b70]" : "fill-accent"}
        />
      ))}
      {labels.map((date, i) => (
        <text
          key={date}
          x={x(date)}
          y={HEIGHT - 12}
          textAnchor={
            labels.length === 1
              ? "middle"
              : i === 0
                ? "start"
                : i === labels.length - 1
                  ? "end"
                  : "middle"
          }
          className={label}
        >
          {tickDate(date)}
        </text>
      ))}
    </svg>
  );
}
