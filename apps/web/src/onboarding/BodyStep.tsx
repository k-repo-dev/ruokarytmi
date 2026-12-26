import { type ActivityLevel, type FormulaSex } from "@ruokarytmi/core";
import { useTranslation } from "react-i18next";
import { bodyProfile, type Draft } from "./draft";
import { Choice, NumberText } from "./fields";

const SEXES: FormulaSex[] = ["female", "male", "average"];
const ACTIVITIES: ActivityLevel[] = ["sedentary", "light", "moderate", "active", "veryActive"];

export function BodyStep({
  draft,
  attempted,
  update,
}: {
  draft: Draft;
  attempted: boolean;
  update: (change: Partial<Draft["body"]>) => void;
}) {
  const { t } = useTranslation();
  const result = bodyProfile(draft);
  const errors = attempted && !result.ok ? result.errors : {};
  const message = (key: string | undefined) => (key === undefined ? undefined : t(key));
  const b = draft.body;
  return (
    <>
      <Choice
        label={t("onboarding.body.sex")}
        description={t("onboarding.body.sexHelp")}
        value={b.sex}
        onChange={(sex) => {
          update({ sex });
        }}
        options={SEXES.map((s) => ({ value: s, label: t(`onboarding.body.sexes.${s}`) }))}
        error={message(errors.sex)}
      />
      <div className="flex flex-wrap gap-6">
        <NumberText
          label={t("onboarding.body.age")}
          unit={t("onboarding.body.years")}
          value={b.age}
          onChange={(age) => {
            update({ age });
          }}
          error={message(errors.ageYears)}
        />
        <NumberText
          label={t("onboarding.body.height")}
          unit="cm"
          decimals
          value={b.height}
          onChange={(height) => {
            update({ height });
          }}
          error={message(errors.heightCm)}
        />
        <NumberText
          label={t("onboarding.body.weight")}
          unit="kg"
          decimals
          value={b.weight}
          onChange={(weight) => {
            update({ weight });
          }}
          error={message(errors.weightKg)}
        />
      </div>
      <Choice
        label={t("onboarding.body.activity")}
        columns={1}
        value={b.activity}
        onChange={(activity) => {
          update({ activity });
        }}
        options={ACTIVITIES.map((a) => ({
          value: a,
          label: t(`onboarding.body.activities.${a}.label`),
          detail: t(`onboarding.body.activities.${a}.example`),
        }))}
        error={message(errors.activity)}
      />
    </>
  );
}
