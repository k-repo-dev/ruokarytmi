import type { MealSlot } from "@ruokarytmi/core";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";

/** Says which meal slots no recipe fits (D8); nothing when there are none. */
export function EmptySlotsNotice(props: {
  slots: MealSlot[];
  /** No slot has a recipe, so no other meal can take the energy. */
  all: boolean;
  /** Links to Settings → Food, from pages where the choices can't be changed. */
  link?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const { slots, all, link = false } = props;
  if (slots.length === 0) return null;
  const names = new Intl.ListFormat(i18n.language, { type: "conjunction" }).format(
    slots.map((s) => t(`slots.${s}`).toLocaleLowerCase(i18n.language)),
  );
  return (
    <div
      role="note"
      data-testid="empty-slots"
      className="rounded-2xl bg-[#fbebd0] px-4.5 py-3 text-[#5a3604]"
    >
      {t("emptySlots.title", { slots: names })}{" "}
      {all ? t("emptySlots.all") : t("emptySlots.spread", { count: slots.length })}{" "}
      {link && (
        <Link
          to="/settings#settings-food"
          className="font-bold text-[#5a3604] underline outline-accent outline-offset-2 focus-visible:outline-2"
        >
          {t("emptySlots.change")}
        </Link>
      )}
    </div>
  );
}
