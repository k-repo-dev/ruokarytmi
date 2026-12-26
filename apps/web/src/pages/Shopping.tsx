import type { StoreSection } from "@ruokarytmi/core";
import { catalog, catalogLookup } from "@ruokarytmi/fooddb";
import { useMemo, useState } from "react";
import { ToggleButton, ToggleButtonGroup } from "react-aria-components";
import { useTranslation } from "react-i18next";
import { Link, useLoaderData, useNavigate } from "react-router";
import { formatNumber } from "../format";
import { pickLanguage } from "../language";
import type { ShoppingData } from "../shopping/data";
import { DateSelect } from "../shopping/DateSelect";
import { type ShoppingRow, shoppingRange, shoppingView } from "../shopping/list";
import { dateOf } from "../today/day";

export { shoppingLoader } from "../shopping/data";

const CATALOG = new Map(catalog.map((i) => [i.key, i]));
const card =
  "rounded-[20px] bg-white px-4.5 py-4 shadow-[0_1px_2px_rgba(42,31,26,.06),0_4px_16px_rgba(42,31,26,.06)]";
const chip =
  "inline-flex min-h-11 flex-none items-center whitespace-nowrap rounded-full bg-[#fbe9c2] px-3.5 text-sm font-bold text-[#5a3f06] outline-accent outline-offset-2 focus-visible:outline-2 data-[selected]:bg-accent data-[selected]:text-white";

/** The shopping list for a range of planned days (L1–L6). */
export function Shopping() {
  const { t, i18n } = useTranslation();
  const data = useLoaderData<ShoppingData>();
  const navigate = useNavigate();
  const lang = pickLanguage(i18n.language, []);
  const [filter, setFilter] = useState<StoreSection | "all">("all");
  const range = useMemo(
    () => shoppingRange(data.plans, data.today, data.asked),
    [data.plans, data.today, data.asked],
  );
  const view = useMemo(
    () => (range ? shoppingView(range, data.recipes, catalogLookup, CATALOG, lang) : null),
    [range, data.recipes, lang],
  );
  const n = (v: number) => formatNumber(v, i18n.language);
  const format = (date: string, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(i18n.language, { ...options, timeZone: "UTC" }).format(dateOf(date));
  const dayLabel = (date: string) =>
    t("week.dayShort", {
      weekday: format(date, { weekday: "short" }),
      day: format(date, { day: "numeric" }),
    });

  const header = (
    <div>
      <p className="text-sm text-muted">{t("shopping.subtitle")}</p>
      <h1 className="font-display text-3xl font-extrabold md:text-4xl">{t("page.shoppingList")}</h1>
    </div>
  );
  if (!range || !view) {
    return (
      <div className="flex flex-col gap-5">
        {header}
        <section className={`${card} flex flex-col items-start gap-3`}>
          <h2 className="font-display text-xl font-extrabold">{t("shopping.empty.title")}</h2>
          <p>{t("shopping.empty.text")}</p>
          <Link to="/week" className="font-bold text-accent underline">
            {t("shopping.empty.week")}
          </Link>
        </section>
      </div>
    );
  }

  const go = (from: string, to: string) => {
    void navigate(`/shopping?from=${from}&to=${to < from ? from : to}`, { replace: true });
  };
  const count = view.sections.reduce((sum, s) => sum + s.rows.length, 0);
  const shown = view.sections.filter((s) => filter === "all" || s.section === filter);
  const amount = (row: ShoppingRow) =>
    row.pieces === undefined
      ? t("units.g", { value: n(row.grams) })
      : t("shopping.pieces", { count: row.pieces, grams: n(row.grams) });

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        {header}
        <div className="flex flex-wrap items-end gap-2">
          <DateSelect
            label={t("shopping.from")}
            value={range.from}
            options={range.dates.map((d) => ({ id: d, label: dayLabel(d) }))}
            onChange={(from) => {
              go(from, range.to);
            }}
          />
          <DateSelect
            label={t("shopping.to")}
            value={range.to}
            options={range.dates
              .filter((d) => d >= range.from)
              .map((d) => ({ id: d, label: dayLabel(d) }))}
            onChange={(to) => {
              go(range.from, to);
            }}
          />
        </div>
      </div>

      <ToggleButtonGroup
        aria-label={t("shopping.sectionsLabel")}
        selectionMode="single"
        disallowEmptySelection
        selectedKeys={[filter]}
        onSelectionChange={(keys) => {
          const [key] = [...keys];
          if (typeof key === "string") setFilter(key as StoreSection | "all");
        }}
        className="flex gap-2 overflow-x-auto pb-0.5 md:flex-wrap"
      >
        <ToggleButton id="all" className={chip}>
          {t("shopping.all", { count })}
        </ToggleButton>
        {view.sections.map(({ section, rows }) => (
          <ToggleButton key={section} id={section} className={chip}>
            {t("shopping.chip", { section: t(`shopping.sections.${section}`), count: rows.length })}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>

      <div className="gap-4.5 md:columns-2">
        {shown.map(({ section, rows }) => (
          <section
            key={section}
            aria-labelledby={`section-${section}`}
            className={`${card} mb-4.5 break-inside-avoid`}
          >
            <h2
              id={`section-${section}`}
              className="mb-1 text-xs font-bold tracking-wide text-muted uppercase"
            >
              {t(`shopping.sections.${section}`)}
            </h2>
            <ul>
              {rows.map((row) => (
                <li
                  key={row.key}
                  className="flex min-h-13 items-center gap-3 border-t border-[#f1e9df] py-1.5"
                >
                  <span>
                    {row.name}
                    {row.ediblePct !== undefined && (
                      <span className="block text-sm text-muted">
                        {t("shopping.edible", { pct: n(row.ediblePct) })}
                      </span>
                    )}
                  </span>
                  <span data-testid="amount" className="ml-auto font-bold whitespace-nowrap">
                    {amount(row)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
        {filter === "all" && view.pantry.length > 0 && (
          <section
            aria-labelledby="section-pantry"
            className="mb-4.5 break-inside-avoid rounded-[20px] bg-[#fbf1e4] px-4.5 py-4"
          >
            <h2
              id="section-pantry"
              className="mb-1 text-xs font-bold tracking-wide text-muted uppercase"
            >
              {t("shopping.pantry")}
            </h2>
            <p className="leading-relaxed">{view.pantry.join(" · ")}</p>
          </section>
        )}
      </div>
    </div>
  );
}
