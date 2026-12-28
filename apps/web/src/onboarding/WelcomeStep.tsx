import { useTranslation } from "react-i18next";
import { setLanguage } from "../i18n";
import { PrivacyNote } from "../layout/PrivacyNote";
import { LANGUAGES, pickLanguage } from "../language";
import { Choice, Note } from "./fields";

export function WelcomeStep() {
  const { t, i18n } = useTranslation();
  return (
    <>
      <p className="text-lg">{t("onboarding.welcome.intro")}</p>
      <Choice
        label={t("language.label")}
        value={pickLanguage(i18n.language, [])}
        onChange={setLanguage}
        columns={1}
        options={LANGUAGES.map((l) => ({ value: l, label: t(`language.${l}`) }))}
      />
      <Note>
        <PrivacyNote />
      </Note>
      <Note tone="warn">{t("onboarding.welcome.notMedical")}</Note>
    </>
  );
}
