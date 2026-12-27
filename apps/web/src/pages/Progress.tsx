import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useLoaderData, useRevalidator } from "react-router";
import { formatGoal, formatNumber } from "../format";
import type { ProgressData } from "../progress/data";
import { Feedback } from "../progress/Feedback";
import { card } from "../progress/styles";
import { SummaryCards } from "../progress/SummaryCards";
import { progressSummary } from "../progress/summary";
import { WeighInList } from "../progress/WeighInList";
import { WeightChart } from "../progress/WeightChart";
import { WeightForm } from "../progress/WeightForm";
import { storage } from "../storage";
import { dateOf } from "../today/day";

export { progressLoader } from "../progress/data";

/** Weigh-ins and what they show (G1–G7). */
export function Progress() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const data = useLoaderData<ProgressData>();
  const revalidator = useRevalidator();
  const [failed, setFailed] = useState(false);
  const [logged, setLogged] = useState("");
  const { weighIns, today } = data;
  const profile = data.profile?.profile;
  const first = weighIns[0];
  const summary = progressSummary(data);
  const goal = data.phase?.goal ?? 0;
  const direction = goal < 0 ? "lose" : goal > 0 ? "gain" : "maintain";

  /** Runs a storage change, then reloads the page data. */
  const run = async (change: Promise<void>, message = "") => {
    setFailed(false);
    setLogged("");
    try {
      await change;
      await revalidator.revalidate();
      setLogged(message);
    } catch {
      setFailed(true);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted">
            {t(`onboarding.goal.directions.${direction}.label`)} ({formatGoal(goal, lang)})
            {first &&
              ` · ${t("progress.since", {
                date: new Intl.DateTimeFormat(lang, {
                  day: "numeric",
                  month: "long",
                  timeZone: "UTC",
                }).format(dateOf(first.date)),
              })}`}
          </p>
          <h1 className="font-display text-3xl font-extrabold md:text-4xl">{t("page.progress")}</h1>
        </div>
        {profile && (
          <WeightForm
            label={t("progress.log.label")}
            submit={t("progress.log.submit")}
            profile={profile}
            className="flex flex-wrap items-end gap-3"
            onSubmit={(kg) => {
              void run(
                storage.put("weighIns", { date: today, kg }),
                t("progress.log.done", { kg: formatNumber(kg, lang, 1) }),
              );
            }}
          />
        )}
      </div>
      <p role="status" className="text-sm font-bold text-muted empty:hidden">
        {logged}
      </p>
      {failed && (
        <p role="alert" className="font-bold text-accent">
          {t("data.failed")}
        </p>
      )}

      {profile && weighIns.length > 0 ? (
        <>
          <SummaryCards summary={summary} />
          <WeightChart weighIns={weighIns} today={today} />
          <Feedback data={data} summary={summary} />
          <WeighInList
            weighIns={weighIns}
            today={today}
            profile={profile}
            onEdit={(record) => void run(storage.put("weighIns", record))}
            onDelete={(date) => run(storage.remove("weighIns", date))}
          />
        </>
      ) : (
        <section className={`${card} flex flex-col gap-2`}>
          <h2 className="font-display text-xl font-extrabold">{t("progress.empty.title")}</h2>
          <p>{t("progress.empty.text")}</p>
        </section>
      )}
    </div>
  );
}
