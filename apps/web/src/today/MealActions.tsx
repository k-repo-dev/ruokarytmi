import type { DayPlan, FixedMeals, PlanContext, Recipe } from "@ruokarytmi/core";
import { Button, CheckboxButton, CheckboxField, ToggleButton } from "react-aria-components";
import { useTranslation } from "react-i18next";
import { actionButton, SwapDialog } from "./SwapDialog";

/** Eaten, Lock, Swap and Save for one meal (D10, D11, P8). */
export function MealActions(props: {
  day: DayPlan;
  mealIndex: number;
  fixed: FixedMeals;
  ctx: PlanContext | null;
  recipe: Recipe;
  mealName: string;
  saved: boolean;
  onEaten: (eaten: boolean) => void;
  onLocked: (locked: boolean) => void;
  onSwap: (recipe: Recipe) => void;
  onSave: () => void;
  /** Asks for a generated recipe for this meal; null when there is none now. */
  suggest: () => Promise<Recipe | null>;
}) {
  const { t } = useTranslation();
  const { day, mealIndex, fixed, ctx, recipe } = props;
  const eaten = fixed.eaten.includes(mealIndex);
  const locked = fixed.locked.includes(mealIndex);
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <CheckboxField isSelected={eaten} onChange={props.onEaten} className="mr-auto">
        <CheckboxButton className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg font-bold outline-accent outline-offset-2 data-[focus-visible]:outline-2">
          {({ isSelected }) => (
            <>
              <span
                aria-hidden="true"
                className={`flex size-5.5 items-center justify-center rounded-md border-2 ${isSelected ? "border-accent bg-accent text-white" : "border-muted bg-white"}`}
              >
                {isSelected && (
                  <svg
                    viewBox="0 0 12 10"
                    className="size-3"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <path d="M1 5l3.5 3.5L11 1" />
                  </svg>
                )}
              </span>
              {t("today.actions.eaten")}
            </>
          )}
        </CheckboxButton>
      </CheckboxField>
      {recipe.source === "generated" && !props.saved && (
        <Button onPress={props.onSave} className={actionButton}>
          {t("today.actions.save")}
        </Button>
      )}
      {!eaten && !locked && ctx && (
        <SwapDialog
          day={day}
          mealIndex={mealIndex}
          fixed={fixed}
          ctx={ctx}
          mealName={props.mealName}
          onChoose={props.onSwap}
          suggest={props.suggest}
        />
      )}
      {!eaten && (
        <ToggleButton
          isSelected={locked}
          onChange={props.onLocked}
          className={`${actionButton} data-[selected]:border-ink data-[selected]:bg-ink data-[selected]:text-white`}
        >
          {locked ? t("today.actions.locked") : t("today.actions.lock")}
        </ToggleButton>
      )}
    </div>
  );
}
