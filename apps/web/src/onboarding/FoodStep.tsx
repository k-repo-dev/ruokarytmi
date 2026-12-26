import { ALLERGENS, type Diet } from "@ruokarytmi/core";
import { useTranslation } from "react-i18next";
import { Check, Checks, Choice } from "./fields";
import { checkFood, type FoodChoice, MEALS, type SnackCount, slotsOf } from "./food";

const DIETS: Diet[] = ["omnivore", "vegetarian", "vegan"];
const SNACKS = ["0", "1", "2"] as const;

export function FoodStep({
  food,
  attempted,
  update,
}: {
  food: FoodChoice;
  attempted: boolean;
  update: (change: Partial<FoodChoice>) => void;
}) {
  const { t } = useTranslation();
  const slotError = attempted && checkFood(food) ? t("onboarding.food.slotCount") : undefined;
  return (
    <>
      <Checks
        label={t("onboarding.food.meals")}
        description={t("onboarding.food.slotsNow", { count: slotsOf(food).length })}
        value={MEALS.filter((m) => food.meals[m])}
        onChange={(chosen) => {
          update({
            meals: {
              breakfast: chosen.includes("breakfast"),
              lunch: chosen.includes("lunch"),
              dinner: chosen.includes("dinner"),
            },
          });
        }}
        options={MEALS.map((m) => ({ value: m, label: t(`slots.${m}`) }))}
        columns={3}
        error={slotError}
      />
      <Choice
        label={t("onboarding.food.snacks")}
        value={String(food.snacks) as (typeof SNACKS)[number]}
        onChange={(n) => {
          update({ snacks: Number(n) as SnackCount });
        }}
        options={SNACKS.map((n) => ({ value: n, label: t(`onboarding.food.snackCounts.${n}`) }))}
      />
      <Choice
        label={t("onboarding.food.diet")}
        value={food.diet}
        onChange={(diet) => {
          update({ diet });
        }}
        options={DIETS.map((d) => ({
          value: d,
          label: t(`onboarding.food.diets.${d}.label`),
          detail: t(`onboarding.food.diets.${d}.detail`),
        }))}
      />
      <Checks
        label={t("onboarding.food.allergens")}
        description={t("onboarding.food.mayContain")}
        value={food.allergens}
        onChange={(allergens) => {
          update({ allergens });
        }}
        options={ALLERGENS.map((a) => ({ value: a, label: t(`allergens.${a}`) }))}
        columns={3}
      />
      <Check
        label={t("onboarding.food.batch")}
        detail={t("onboarding.food.batchDetail")}
        isSelected={food.batchCooking}
        onChange={(batchCooking) => {
          update({ batchCooking });
        }}
      />
    </>
  );
}
