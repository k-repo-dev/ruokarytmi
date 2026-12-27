import { useTranslation } from "react-i18next";
import type { Draft } from "./draft";
import { Note, YesNo } from "./fields";

export function EligibilityStep({
  draft,
  update,
  askAdult = true,
}: {
  draft: Draft;
  /** Settings leaves it out: only adults get there, and the age has its own limits. */
  askAdult?: boolean;
  update: (change: Partial<Draft["eligibility"]>) => void;
}) {
  const { t } = useTranslation();
  const e = draft.eligibility;
  const yesNo = { yes: t("common.yes"), no: t("common.no") };
  return (
    <>
      {askAdult && (
        <YesNo
          label={t("onboarding.eligibility.adult")}
          value={e.isAdult}
          onChange={(isAdult) => {
            update({ isAdult });
          }}
          {...yesNo}
        />
      )}
      <YesNo
        label={t("onboarding.eligibility.pregnant")}
        value={e.pregnantOrBreastfeeding}
        onChange={(pregnantOrBreastfeeding) => {
          update({ pregnantOrBreastfeeding });
        }}
        {...yesNo}
      />
      {e.pregnantOrBreastfeeding === true && (
        <Note>{t("onboarding.eligibility.maintenanceOnly")}</Note>
      )}
      <YesNo
        label={t("onboarding.eligibility.medical")}
        value={e.edHistoryOrMedical}
        onChange={(edHistoryOrMedical) => {
          update({ edHistoryOrMedical });
        }}
        {...yesNo}
      />
      {e.edHistoryOrMedical === true && (
        <Note tone="warn">{t("onboarding.eligibility.professional")}</Note>
      )}
    </>
  );
}
