import { useTranslation } from "react-i18next";

/** Under 18 (E6): the app stops here. */
export function Blocked() {
  const { t } = useTranslation();
  return <p className="text-lg">{t("onboarding.blocked.text")}</p>;
}
