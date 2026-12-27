import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLoaderData, useLocation } from "react-router";
import { setLanguage } from "../i18n";
import { LANGUAGES, pickLanguage } from "../language";
import { Choice } from "../onboarding/fields";
import type { SettingsData } from "../settings/data";
import { UserSettings } from "../settings/UserSettings";
import { DataSection } from "./DataSection";

export { settingsLoader } from "../settings/data";

/** Everything onboarding asked, the language, and the user's data (E4, G6). */
export function Settings() {
  const { t, i18n } = useTranslation();
  const data = useLoaderData<SettingsData>();
  const { hash } = useLocation();
  useEffect(() => {
    // A link to one section, such as #settings-food: focusing its heading also scrolls to it.
    if (hash) document.getElementById(hash.slice(1))?.focus();
  }, [hash]);
  return (
    <div className="flex flex-col gap-8">
      <h1 className="font-display text-3xl font-extrabold md:text-4xl">{t("page.settings")}</h1>
      <Choice
        label={t("language.label")}
        value={pickLanguage(i18n.language, [])}
        onChange={setLanguage}
        options={LANGUAGES.map((l) => ({ value: l, label: t(`language.${l}`) }))}
      />
      {data.records && <UserSettings data={data} records={data.records} />}
      <DataSection />
      <Link to="/about" className="self-start font-bold text-accent underline">
        {t("about.link")}
      </Link>
    </div>
  );
}
