import type { DateRange } from "@ruokarytmi/core";
import type { TFunction } from "i18next";
import { formatNumber } from "../format";
import type { ShoppingView } from "./list";

const at = (date: string) => new Date(`${date}T12:00:00Z`);

/** A list date in the language's short form: "ma 21.12.", "mån 21/12", "Mon 21 Dec". */
export function listDate(date: string, t: TFunction, lang: string): string {
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(lang, { ...options, timeZone: "UTC" }).format(at(date));
  return t("shopping.copy.date", {
    weekday: part({ weekday: "short" }),
    day: part({ day: "numeric" }),
    month: at(date).getUTCMonth() + 1,
    monthShort: part({ month: "short" }),
  });
}

/** The list's title line with its dates: "Ostoslista ma 21.12.–ke 23.12.". */
export function listTitle(range: DateRange, t: TFunction, lang: string): string {
  const dates =
    range.from === range.to
      ? listDate(range.from, t, lang)
      : `${listDate(range.from, t, lang)}–${listDate(range.to, t, lang)}`;
  return t("shopping.copy.title", { dates });
}

const lowerFirst = (name: string, lang: string) =>
  name.charAt(0).toLocaleLowerCase(lang) + name.slice(1);

/**
 * The list as plain text for copying and sharing (L6): a title line with the range, then each
 * section's items as "- name amount", then the pantry on one line. Ticks are not included.
 */
export function shoppingText(
  view: ShoppingView,
  range: DateRange,
  t: TFunction,
  lang: string,
): string {
  const n = (v: number) => formatNumber(v, lang);
  const blocks = [
    listTitle(range, t, lang),
    ...view.sections.map(({ section, rows }) =>
      [
        t(`shopping.sections.${section}`),
        ...rows.map((row) => {
          const amount =
            row.pieces === undefined
              ? t("units.g", { value: n(row.grams) })
              : t("shopping.copy.pieces", { count: row.pieces, grams: n(row.grams) });
          return `- ${row.name} ${amount}`;
        }),
      ].join("\n"),
    ),
    ...(view.pantry.length > 0
      ? [
          t("shopping.copy.pantry", {
            items: view.pantry.map((p) => lowerFirst(p, lang)).join(", "),
          }),
        ]
      : []),
  ];
  return blocks.join("\n\n");
}
