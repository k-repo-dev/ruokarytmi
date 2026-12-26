import { release } from "@ruokarytmi/fooddb";
import { useTranslation } from "react-i18next";

/** Not medical advice, raw weights, "may contain" (decided 25 Dec) and the Fineli line (F9). */
export function TodayFooter() {
  const { t } = useTranslation();
  return (
    <footer className="flex flex-col gap-1 text-sm text-muted">
      <p>{t("today.footer.weights")}</p>
      <p>{t("today.footer.mayContain")}</p>
      <p>{t("today.footer.fineli", { release })}</p>
    </footer>
  );
}
