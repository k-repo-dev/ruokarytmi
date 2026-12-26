import { useTranslation } from "react-i18next";
import { setLanguage } from "../i18n";
import { LANGUAGES, pickLanguage } from "../language";

export function LanguageSwitch() {
  const { t, i18n } = useTranslation();
  return (
    <label className="flex items-center gap-2 text-sm text-muted">
      <span className="sr-only">{t("language.label")}</span>
      <select
        value={pickLanguage(i18n.language, [])}
        onChange={(e) => {
          setLanguage(pickLanguage(e.target.value, []));
        }}
        className="rounded-full border border-line bg-ground px-1.5 py-1 text-ink md:px-2"
      >
        {LANGUAGES.map((l) => (
          <option key={l} value={l} lang={l}>
            {t(`language.${l}`)}
          </option>
        ))}
      </select>
    </label>
  );
}
