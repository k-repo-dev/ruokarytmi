import type { StoreSection } from "@ruokarytmi/core";
import { catalog, catalogLookup } from "@ruokarytmi/fooddb";
import { useEffect, useMemo, useState } from "react";
import {
  Button,
  CheckboxButton,
  CheckboxField,
  ToggleButton,
  ToggleButtonGroup,
} from "react-aria-components";
import { useTranslation } from "react-i18next";
import { Link, useLoaderData, useNavigate } from "react-router";
import { formatNumber } from "../format";
import { pickLanguage } from "../language";
import type { ShoppingData } from "../shopping/data";
import { DateSelect } from "../shopping/DateSelect";
import { type ShoppingRow, shoppingRange, shoppingView, tickedKeys } from "../shopping/list";
import { listTitle, shoppingText } from "../shopping/text";
import { storage } from "../storage";
import { dateOf } from "../today/day";

export { shoppingLoader } from "../shopping/data";

const CATALOG = new Map(catalog.map((i) => [i.key, i]));
const card =
  "rounded-[20px] bg-white px-4.5 py-4 shadow-[0_1px_2px_rgba(42,31,26,.06),0_4px_16px_rgba(42,31,26,.06)]";
const action =
  "inline-flex min-h-11 items-center justify-center rounded-full border px-4 font-bold outline-accent outline-offset-2 focus-visible:outline-2";
const chip =
  "inline-flex min-h-11 flex-none items-center whitespace-nowrap rounded-full bg-[#fbe9c2] px-3.5 text-sm font-bold text-[#5a3f06] outline-accent outline-offset-2 focus-visible:outline-2 data-[selected]:bg-accent data-[selected]:text-white";

/** The shopping list for a range of planned days (L1–L6). */
export function Shopping() {
  const { t, i18n } = useTranslation();
  const data = useLoaderData<ShoppingData>();
  const navigate = useNavigate();
  const lang = pickLanguage(i18n.language, []);
  const [filter, setFilter] = useState<StoreSection | "all">("all");
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  const canShare = typeof navigator.share === "function";
  const range = useMemo(
    () => shoppingRange(data.plans, data.today, data.asked),
    [data.plans, data.today, data.asked],
  );
  const view = useMemo(
    () => (range ? shoppingView(range, data.recipes, catalogLookup, CATALOG, lang) : null),
    [range, data.recipes, lang],
  );
  const stored = useMemo(
    () => (range ? tickedKeys(data.ticks, range) : new Set<string>()),
    [data.ticks, range],
  );
  const [ticked, setTicked] = useState(stored);
  useEffect(() => {
    setTicked(stored);
  }, [stored]);
  const n = (v: number) => formatNumber(v, i18n.language);
  const format = (date: string, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(i18n.language, { ...options, timeZone: "UTC" }).format(dateOf(date));
  const dayLabel = (date: string) =>
    t("week.dayShort", {
      weekday: format(date, { weekday: "short" }),
      day: format(date, { day: "numeric" }),
    });

  const header = (subtitle: string) => (
    <div>
      <p className="text-sm text-muted">{subtitle}</p>
      <h1 className="font-display text-3xl font-extrabold md:text-4xl">{t("page.shoppingList")}</h1>
    </div>
  );
  if (!range || !view) {
    return (
      <div className="flex flex-col gap-5">
        {header(t("shopping.subtitle"))}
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

  const text = () => shoppingText(view, range, t, i18n.language);
  const copy = () => {
    setCopied(false);
    navigator.clipboard
      .writeText(text())
      .then(() => {
        setCopied(true);
      })
      .catch(() => {
        setFailed(true);
      });
  };
  const share = () => {
    navigator.share({ title: t("page.shoppingList"), text: text() }).catch(() => {
      // Closing the share sheet rejects too; there is nothing to report.
    });
  };

  const go = (from: string, to: string) => {
    void navigate(`/shopping?from=${from}&to=${to < from ? from : to}`, { replace: true });
  };
  const count = view.sections.reduce((sum, s) => sum + s.rows.length, 0);
  const bought = view.sections.reduce(
    (sum, s) => sum + s.rows.filter((r) => ticked.has(r.key)).length,
    0,
  );
  const tick = (itemKey: string, on: boolean) => {
    setTicked((current) => {
      const next = new Set(current);
      if (on) next.add(itemKey);
      else next.delete(itemKey);
      return next;
    });
    setFailed(false);
    const { from, to } = range;
    (on
      ? storage.put("shoppingTicks", { from, to, itemKey })
      : storage.remove("shoppingTicks", [from, to, itemKey])
    ).catch(() => {
      setFailed(true);
    });
  };
  const shown = view.sections.filter((s) => filter === "all" || s.section === filter);
  const amount = (row: ShoppingRow) =>
    row.pieces === undefined
      ? t("units.g", { value: n(row.grams) })
      : t("shopping.pieces", { count: row.pieces, grams: n(row.grams) });

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        {header(
          `${t("shopping.subtitle")} · ${t("shopping.bought", { done: bought, total: count })}`,
        )}
        <div className="flex flex-wrap items-end gap-2 print:hidden">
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
        className="flex gap-2 overflow-x-auto pb-0.5 md:flex-wrap print:hidden"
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
      <p className="hidden font-bold print:block">{listTitle(range, t, i18n.language)}</p>
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <Button onPress={copy} className={`${action} border-line bg-white`}>
          {t("shopping.copyButton")}
        </Button>
        <Button
          onPress={() => {
            window.print();
          }}
          className={`${action} border-line bg-white`}
        >
          {t("shopping.print")}
        </Button>
        {canShare && (
          <Button onPress={share} className={`${action} border-accent bg-accent text-white`}>
            {t("shopping.share")}
          </Button>
        )}
        <span role="status" className="text-sm font-bold text-muted">
          {copied ? t("shopping.copied") : ""}
        </span>
      </div>
      {failed && (
        <p role="alert" className="font-bold text-accent">
          {t("data.failed")}
        </p>
      )}

      <div className="gap-4.5 md:columns-2">
        {shown.map(({ section, rows }) => (
          <section
            key={section}
            aria-labelledby={`section-${section}`}
            className={`${card} mb-4.5 break-inside-avoid print:shadow-none print:ring-1 print:ring-line`}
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
                  data-testid={`item-${row.key}`}
                  className="border-t border-[#f1e9df]"
                >
                  <CheckboxField
                    isSelected={ticked.has(row.key)}
                    onChange={(on) => {
                      tick(row.key, on);
                    }}
                  >
                    <CheckboxButton className="flex min-h-13 w-full cursor-pointer items-center gap-3 rounded-lg py-1.5 outline-accent outline-offset-2 data-[focus-visible]:outline-2">
                      {({ isSelected }) => (
                        <>
                          <span
                            aria-hidden="true"
                            className={`flex size-5.5 flex-none items-center justify-center rounded-md border-2 ${isSelected ? "border-accent bg-accent text-white" : "border-muted bg-white"}`}
                          >
                            {isSelected && (
                              <svg
                                viewBox="0 0 12 10"
                                className="size-3"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                              >
                                <path d="M1 5l3.5 3.5L11 1" />
                              </svg>
                            )}
                          </span>
                          <span className={isSelected ? "text-muted line-through" : ""}>
                            <span data-testid="item-name">{row.name}</span>
                            {row.ediblePct !== undefined && (
                              <span className="block text-sm text-muted">
                                {t("shopping.edible", { pct: n(row.ediblePct) })}
                              </span>
                            )}
                          </span>
                          <span
                            data-testid="amount"
                            className="ml-auto font-bold whitespace-nowrap"
                          >
                            {amount(row)}
                          </span>
                        </>
                      )}
                    </CheckboxButton>
                  </CheckboxField>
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
