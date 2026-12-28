import { useTranslation } from "react-i18next";

/** What stays in the browser, what is sent for generated recipes, and what the IP is used for (R8). */
export function PrivacyNote() {
  const { t } = useTranslation();
  return (
    <span className="flex flex-col gap-1.5">
      <span>{t("privacy.stays")}</span>
      <span>{t("privacy.sent")}</span>
      <span>{t("privacy.ip")}</span>
    </span>
  );
}
