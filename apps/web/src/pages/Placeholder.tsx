import { useTranslation } from "react-i18next";
import type { PageKey } from "../routes";

/** A page that only shows its heading, until its screen is built (#18–#23). */
export function Placeholder({ page }: { page: PageKey }) {
  const { t } = useTranslation();
  return (
    <section>
      <h1 className="font-display text-2xl font-extrabold">{t(`page.${page}`)}</h1>
    </section>
  );
}
