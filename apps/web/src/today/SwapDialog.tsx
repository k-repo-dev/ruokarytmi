import {
  type DayPlan,
  type FixedMeals,
  type PlanContext,
  type Recipe,
  swapCandidates,
} from "@ruokarytmi/core";
import { useMemo } from "react";
import { Button, Dialog, DialogTrigger, Heading, Modal, ModalOverlay } from "react-aria-components";
import { useTranslation } from "react-i18next";
import { formatNumber } from "../format";
import { pickLanguage } from "../language";
import { mealTotals } from "./meal";

export const actionButton =
  "inline-flex min-h-11 items-center justify-center rounded-full border border-line bg-white px-4 font-bold outline-accent outline-offset-2 focus-visible:outline-2 data-[disabled]:opacity-60";

function Candidates(props: {
  day: DayPlan;
  mealIndex: number;
  fixed: FixedMeals;
  ctx: PlanContext;
  onChoose: (recipe: Recipe) => void;
}) {
  const { day, mealIndex, fixed, ctx, onChoose } = props;
  const { t, i18n } = useTranslation();
  const lang = pickLanguage(i18n.language, []);
  const n = (v: number) => formatNumber(v, i18n.language);
  const candidates = useMemo(
    () => swapCandidates(day, mealIndex, fixed, ctx),
    [day, mealIndex, fixed, ctx],
  );
  if (candidates.length === 0) return <p className="mt-3">{t("today.swap.none")}</p>;
  return (
    <ul className="mt-3 flex flex-col gap-2">
      {candidates.map(({ recipe, day: solved }) => {
        const meal = solved.meals[mealIndex];
        const totals = meal ? mealTotals(meal, recipe, ctx.lookup) : null;
        return (
          <li key={recipe.id}>
            <Button
              onPress={() => {
                onChoose(recipe);
              }}
              className="flex w-full flex-col items-start rounded-2xl border border-line bg-white px-4 py-3 text-left outline-accent outline-offset-2 hover:border-accent focus-visible:outline-2"
            >
              <span className="font-bold">{recipe.names[lang]}</span>
              {totals && (
                <span className="text-sm text-muted">
                  {t("today.swap.numbers", { kcal: n(totals.kcal), protein: n(totals.proteinG) })}
                  {solved.status.kind === "gap" ? ` · ${t("today.swap.offTarget")}` : ""}
                </span>
              )}
            </Button>
          </li>
        );
      })}
    </ul>
  );
}

/** Swap (P8): up to 5 recipes that fit the slot, each with its kcal and protein (#13). */
export function SwapDialog(props: {
  day: DayPlan;
  mealIndex: number;
  fixed: FixedMeals;
  ctx: PlanContext;
  mealName: string;
  onChoose: (recipe: Recipe) => void;
}) {
  const { t } = useTranslation();
  return (
    <DialogTrigger>
      <Button className={actionButton}>{t("today.actions.swap")}</Button>
      <ModalOverlay className="fixed inset-0 z-20 flex items-center justify-center bg-ink/40 p-4">
        <Modal className="max-h-[85dvh] w-full max-w-md overflow-y-auto rounded-2xl bg-ground p-5 shadow-xl">
          <Dialog className="outline-none">
            {({ close }) => (
              <>
                <Heading slot="title" className="font-display text-lg font-extrabold">
                  {t("today.swap.title", { meal: props.mealName })}
                </Heading>
                <Candidates
                  {...props}
                  onChoose={(recipe) => {
                    close();
                    props.onChoose(recipe);
                  }}
                />
                <div className="mt-4 flex justify-end">
                  <Button onPress={close} className={actionButton}>
                    {t("common.cancel")}
                  </Button>
                </div>
              </>
            )}
          </Dialog>
        </Modal>
      </ModalOverlay>
    </DialogTrigger>
  );
}
