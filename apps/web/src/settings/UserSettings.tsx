import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { useRevalidator } from "react-router";
import { formatGoal } from "../format";
import { BodyStep } from "../onboarding/BodyStep";
import { checkBody } from "../onboarding/draft";
import { EligibilityStep } from "../onboarding/EligibilityStep";
import { checkFood, foodOf } from "../onboarding/food";
import { FoodStep } from "../onboarding/FoodStep";
import { checkGoal, choiceOf, goalSchedule } from "../onboarding/goal";
import { GoalStep } from "../onboarding/GoalStep";
import { allowedWeekGoal } from "../plan";
import { dateOf } from "../today/day";
import { keptMeals, replanFrom } from "../week/week";
import { profileDraft, type UserRecords, withFood, withGoal, withProfile } from "./change";
import { saveRecords, type SettingsData } from "./data";
import { type SaveState, Section } from "./Section";

type SectionId = "profile" | "goal" | "food";

/** Profile, goal and food settings; each saves on its own and re-plans the remaining days. */
export function UserSettings({ data, records }: { data: SettingsData; records: UserRecords }) {
  const { t, i18n } = useTranslation();
  const revalidator = useRevalidator();
  const [result, setResult] = useState<{
    section: SectionId;
    state: SaveState;
    error: string | null;
  } | null>(null);

  const save = (section: SectionId, error: string | null, next: UserRecords | null) => {
    if (error !== null || next === null) {
      setResult({ section, state: "idle", error });
      return;
    }
    setResult({ section, state: "saving", error: null });
    saveRecords(data, records, next)
      .then(() => revalidator.revalidate())
      .then(() => {
        setResult({ section, state: "saved", error: null });
      })
      .catch(() => {
        setResult({ section, state: "failed", error: null });
      });
  };
  const sectionProps = (section: SectionId) => {
    const mine = result?.section === section ? result : null;
    return {
      id: `settings-${section}`,
      title: t(`settings.${section}.title`),
      // Two saves at once would each start from the same records.
      state: result?.state === "saving" ? ("saving" as const) : (mine?.state ?? "idle"),
      error: mine?.error ?? null,
    };
  };
  /** An edit makes the last result out of date. */
  const edited = () => {
    setResult((r) => (r?.state === "saving" ? r : null));
  };
  const impact = <Impact data={data} />;

  return (
    <>
      <ProfileSection
        records={records}
        language={i18n.language}
        onEdit={edited}
        render={(children, attempt) => (
          <Section
            {...sectionProps("profile")}
            impact={impact}
            onSave={() => {
              const { error, next } = attempt();
              save("profile", error, next);
            }}
          >
            {children}
          </Section>
        )}
      />
      <GoalSection
        // A pregnancy answer saved above changes the goal itself: start from the new one.
        key={String(records.profile.profile.pregnantOrBreastfeeding)}
        records={records}
        onEdit={edited}
        render={(children, attempt) => (
          <Section
            {...sectionProps("goal")}
            impact={impact}
            onSave={() => {
              const { error, next } = attempt();
              save("goal", error, next);
            }}
          >
            {children}
          </Section>
        )}
      />
      <FoodSection
        records={records}
        onEdit={edited}
        render={(children, attempt) => (
          <Section
            {...sectionProps("food")}
            impact={
              <>
                {impact}
                <p>{t("settings.food.locked")}</p>
              </>
            }
            onSave={() => {
              const { error, next } = attempt();
              save("food", error, next);
            }}
          >
            {children}
          </Section>
        )}
      />
    </>
  );
}

interface Attempt {
  error: string | null;
  next: UserRecords | null;
}
type Render = (children: ReactNode, attempt: () => Attempt) => ReactNode;

function ProfileSection(props: {
  records: UserRecords;
  language: string;
  onEdit: () => void;
  render: Render;
}) {
  const { records, language, onEdit, render } = props;
  const [draft, setDraft] = useState(() => profileDraft(records.profile, language));
  const [attempted, setAttempted] = useState(false);
  return render(
    <>
      <BodyStep
        draft={draft}
        attempted={attempted}
        update={(change) => {
          setDraft({ ...draft, body: { ...draft.body, ...change } });
          onEdit();
        }}
      />
      <EligibilityStep
        draft={draft}
        askAdult={false}
        update={(change) => {
          setDraft({ ...draft, eligibility: { ...draft.eligibility, ...change } });
          onEdit();
        }}
      />
    </>,
    () => {
      setAttempted(true);
      return { error: checkBody(draft), next: withProfile(records, draft, language) };
    },
  );
}

function GoalSection(props: { records: UserRecords; onEdit: () => void; render: Render }) {
  const { records, onEdit, render } = props;
  const { t, i18n } = useTranslation();
  const { phase, settings } = records;
  const profile = records.profile.profile;
  const [choice, setChoice] = useState(() => choiceOf(phase.goal, settings.transitionStyle));
  const from = allowedWeekGoal(records.profile, phase);
  const next = withGoal(records, choice);
  const changes = next !== null && next !== records;
  // Unchanged: the weeks still to come in the saved schedule.
  const weeks = changes ? goalSchedule(choice, from) : phase.schedule.slice(phase.weekIndex);
  return render(
    <>
      <GoalStep
        profile={profile}
        choice={choice}
        from={from}
        update={(change) => {
          setChoice({ ...choice, ...change });
          onEdit();
        }}
      />
      <div>
        <h3 id="schedule" className="font-display text-lg font-extrabold">
          {t("settings.goal.schedule")}
        </h3>
        <ol aria-labelledby="schedule" className="mt-2 flex flex-wrap gap-2">
          {(weeks ?? []).map((goal, i, all) => (
            <li key={i} className="rounded-2xl bg-white px-4 py-2">
              <span className="block text-sm text-muted">
                {i === all.length - 1
                  ? t("settings.goal.weekOn", { week: i + 1 })
                  : t("settings.goal.week", { week: i + 1 })}
              </span>
              <span className="font-bold">{formatGoal(goal, i18n.language)}</span>
            </li>
          ))}
        </ol>
        <p className="mt-2 text-sm text-muted">{t("settings.goal.scheduleHelp")}</p>
      </div>
    </>,
    () => ({ error: checkGoal(choice, profile, from), next }),
  );
}

function FoodSection(props: { records: UserRecords; onEdit: () => void; render: Render }) {
  const { records, onEdit, render } = props;
  const [food, setFood] = useState(() => foodOf(records.settings));
  const [attempted, setAttempted] = useState(false);
  return render(
    <FoodStep
      food={food}
      attempted={attempted}
      update={(change) => {
        setFood({ ...food, ...change });
        onEdit();
      }}
    />,
    () => {
      setAttempted(true);
      return { error: checkFood(food), next: withFood(records, food) };
    },
  );
}

/** Which days a saved change re-plans, and how many meals stay. */
function Impact({ data }: { data: SettingsData }) {
  const { t, i18n } = useTranslation();
  const { today } = data;
  const left = data.plans.filter((p) => replanFrom(p, today) !== null);
  const dates = left
    .flatMap((p) => p.plan.days.map((d) => d.date))
    .filter((d) => d >= today)
    .sort();
  const [from] = dates;
  const to = dates.at(-1);
  if (from === undefined || to === undefined) return <p>{t("settings.noPlan")}</p>;
  const range = new Intl.DateTimeFormat(i18n.language, {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).formatRange(dateOf(from), dateOf(to));
  const kept = left.reduce((sum, p) => sum + keptMeals(p, today), 0);
  return (
    <>
      <p>{t("settings.replans", { range })}</p>
      {kept > 0 && <p>{t("week.newPlan.kept", { count: kept })}</p>}
    </>
  );
}
