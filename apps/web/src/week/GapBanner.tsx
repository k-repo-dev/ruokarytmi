import type { DayPlan } from "@ruokarytmi/core";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { gapText } from "./GapPill";

/** A gap day's warning with its numbers (P7), and the way to fix it on Today. */
export function GapBanner({ day, title }: { day: DayPlan; title: string }) {
  const { t, i18n } = useTranslation();
  const text = gapText(t, i18n.language, day.status);
  if (text === null) return null;
  return (
    <div role="note" className="rounded-2xl bg-[#fbebd0] px-4.5 py-3 text-[#5a3604]">
      <strong>{t("week.gap.title", { day: title, numbers: text })}</strong> {t("week.gap.text")}{" "}
      <Link
        to={`/today?date=${day.date}`}
        className="font-bold text-[#5a3604] underline outline-accent outline-offset-2 focus-visible:outline-2"
      >
        {t("week.gap.open", { day: title })}
      </Link>
    </div>
  );
}
