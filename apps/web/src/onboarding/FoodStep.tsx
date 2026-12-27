import { ALLERGENS, type Diet } from "@ruokarytmi/core";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { EmptySlotsNotice } from "../food/EmptySlotsNotice";
import { slotsWithoutRecipe } from "../food/emptySlots";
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
  const { allergens, diet } = food;
  const slots = slotsOf(food);
  const empty = useMemo(
    () => slotsWithoutRecipe([...MEALS, "snack"], { allergens, diet }),
    [allergens, diet],
  ).filter((slot) => slots.includes(slot));
  const slotError = attempted && checkFood(food) ? t("onboarding.food.slotCount") : undefined;
  return (
    <>
      <Checks
        label={t("onboarding.food.meals")}
        description={t("onboarding.food.slotsNow", { count: slots.length })}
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
      {/* The live region stays in the page, so that a notice appearing in it is announced. */}
      <div aria-live="polite" className="empty:-mt-6">
        <EmptySlotsNotice slots={empty} all={slots.every((slot) => empty.includes(slot))} />
      </div>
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
