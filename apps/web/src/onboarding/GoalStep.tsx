import type { Profile, TransitionStyle } from "@ruokarytmi/core";
import { useTranslation } from "react-i18next";
import { formatNumber } from "../format";
import { Choice } from "./fields";
import { EstimatePanel } from "./EstimatePanel";
import {
  chosenGoal,
  type Direction,
  type GoalChoice,
  goalAvailability,
  goalSchedule,
  type Pace,
  type RecentEating,
  transitionMatters,
  type Unavailable,
} from "./goal";

const DIRECTIONS: Direction[] = ["lose", "gain", "maintain", "unsure"];
const PACES: Pace[] = ["comfortable", "faster"];
const RECENT: RecentEating[] = ["gaining", "maintaining", "losing", "unknown"];
const STYLES: TransitionStyle[] = ["gradual", "viaMaintenance"];

export function GoalStep({
  profile,
  choice,
  update,
}: {
  profile: Profile;
  choice: GoalChoice;
  update: (change: Partial<GoalChoice>) => void;
}) {
  const { t, i18n } = useTranslation();
  const available = goalAvailability(profile);
  const why = (u: Unavailable) => {
    if (!u) return undefined;
    const values = Object.fromEntries(
      Object.entries(u.values ?? {}).map(([k, v]) => [k, formatNumber(v, i18n.language)]),
    );
    return t(u.key, values);
  };
  const showPace = choice.direction === "lose" || choice.direction === "gain";
  const paceBlocked = (p: Pace) => (choice.direction === "lose" ? available.pace[p] : null);
  const schedule = goalSchedule(choice);

  return (
    <div className="grid items-start gap-7 md:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex min-w-0 flex-col gap-6">
        <p className="text-muted">{t("onboarding.goal.intro")}</p>
        <Choice
          label={t("onboarding.goal.goal")}
          value={choice.direction}
          onChange={(direction) => {
            const keepPace = direction !== "lose" || available.pace[choice.pace] === null;
            update({ direction, pace: keepPace ? choice.pace : "comfortable" });
          }}
          options={DIRECTIONS.map((d) => ({
            value: d,
            label: t(`onboarding.goal.directions.${d}.label`),
            detail: why(available.direction[d]) ?? t(`onboarding.goal.directions.${d}.detail`),
            disabled: available.direction[d] !== null,
          }))}
        />
        {showPace && (
          <Choice
            label={t("onboarding.goal.pace")}
            value={choice.pace}
            onChange={(pace) => {
              update({ pace });
            }}
            options={PACES.map((p) => ({
              value: p,
              label: t(`onboarding.goal.paces.${p}.label`),
              detail:
                why(paceBlocked(p)) ??
                t(`onboarding.goal.paces.${p}.${choice.direction === "gain" ? "over" : "under"}`),
              disabled: paceBlocked(p) !== null,
            }))}
          />
        )}
        <Choice
          label={t("onboarding.goal.recent")}
          value={choice.recent}
          onChange={(recent) => {
            update({ recent });
          }}
          options={RECENT.map((r) => ({ value: r, label: t(`onboarding.goal.recents.${r}`) }))}
        />
        {transitionMatters(choice) && (
          <Choice
            label={t("onboarding.goal.style")}
            description={t("onboarding.goal.styleHelp")}
            value={choice.style}
            onChange={(style) => {
              update({ style });
            }}
            options={STYLES.map((s) => ({
              value: s,
              label: t(`onboarding.goal.styles.${s}.label`),
              detail: t(`onboarding.goal.styles.${s}.detail`),
            }))}
          />
        )}
      </div>
      <EstimatePanel
        profile={profile}
        goal={chosenGoal(choice)}
        firstWeek={schedule?.[0] ?? null}
      />
    </div>
  );
}
