import { type ReactNode, useEffect, useRef, useState } from "react";
import { Button } from "react-aria-components";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { PlanningDialog } from "../ai/PlanningDialog";
import { pickLanguage } from "../language";
import { Blocked } from "./Blocked";
import { BodyStep } from "./BodyStep";
import {
  bodyProfile,
  checkBody,
  checkEligibility,
  type Draft,
  EMPTY_DRAFT,
  type StepCheck,
} from "./draft";
import { EligibilityStep } from "./EligibilityStep";
import { checkFood } from "./food";
import { FoodStep } from "./FoodStep";
import { checkGoal } from "./goal";
import { GoalStep } from "./GoalStep";
import { saveOnboarding } from "./save";
import { WelcomeStep } from "./WelcomeStep";

export const STEP_COUNT = 5;

const button =
  "min-h-11 rounded-full border px-5 font-bold outline-accent outline-offset-2 focus-visible:outline-2";

interface Step {
  key: string;
  /** `attempted`: the user pressed Continue on this step and it wasn't ready. */
  render: (draft: Draft, setDraft: (next: Draft) => void, attempted: boolean) => ReactNode;
  check: (draft: Draft) => StepCheck;
}

const STEPS: Step[] = [
  { key: "welcome", render: () => <WelcomeStep />, check: () => null },
  {
    key: "eligibility",
    render: (draft, setDraft) => (
      <EligibilityStep
        draft={draft}
        update={(change) => {
          setDraft({ ...draft, eligibility: { ...draft.eligibility, ...change } });
        }}
      />
    ),
    check: checkEligibility,
  },
  {
    key: "body",
    render: (draft, setDraft, attempted) => (
      <BodyStep
        draft={draft}
        attempted={attempted}
        update={(change) => {
          setDraft({ ...draft, body: { ...draft.body, ...change } });
        }}
      />
    ),
    check: checkBody,
  },
  {
    key: "goal",
    render: (draft, setDraft) => {
      const body = bodyProfile(draft);
      if (!body.ok) return null;
      return (
        <GoalStep
          profile={body.profile}
          choice={draft.goal}
          update={(change) => {
            setDraft({ ...draft, goal: { ...draft.goal, ...change } });
          }}
        />
      );
    },
    check: (draft) => {
      const body = bodyProfile(draft);
      return body.ok ? checkGoal(draft.goal, body.profile) : "onboarding.body.fix";
    },
  },
  {
    key: "food",
    render: (draft, setDraft, attempted) => (
      <FoodStep
        food={draft.food}
        attempted={attempted}
        update={(change) => {
          setDraft({ ...draft, food: { ...draft.food, ...change } });
        }}
      />
    ),
    check: (draft) => checkFood(draft.food),
  },
];

/** The five onboarding steps (D4, E1–E7), from nothing to the first week plan. */
export function Onboarding() {
  const { t, i18n } = useTranslation();
  const [index, setIndex] = useState(0);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [blocked, setBlocked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempted, setAttempted] = useState(false);
  const [saving, setSaving] = useState(false);
  const navigate = useNavigate();
  const last = index === STEPS.length - 1;
  const heading = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    heading.current?.focus();
  }, [index, blocked]);

  const step = STEPS[index] ?? STEPS[0];
  if (!step) throw new Error("No onboarding steps");
  const title = blocked ? t("onboarding.blocked.title") : t(`onboarding.${step.key}.title`);

  const change = (next: Draft) => {
    setDraft(next);
    setError(null);
  };
  const back = () => {
    setError(null);
    setAttempted(false);
    if (blocked) setBlocked(false);
    else setIndex((i) => Math.max(0, i - 1));
  };
  const next = () => {
    const problem = step.check(draft);
    if (problem === "onboarding.eligibility.blocked") {
      setBlocked(true);
      return;
    }
    if (problem) {
      setError(problem);
      setAttempted(true);
      return;
    }
    setAttempted(false);
    if (!last) {
      setIndex((i) => i + 1);
      return;
    }
    setSaving(true);
    saveOnboarding(draft, pickLanguage(i18n.language, []))
      .then(() => navigate("/today", { replace: true }))
      .catch(() => {
        setSaving(false);
        setError("onboarding.food.failed");
      });
  };

  return (
    <div className="mx-auto flex min-h-dvh max-w-5xl flex-col gap-6 px-4 py-6">
      <PlanningDialog isOpen={saving} />
      <header className="flex flex-wrap items-center justify-between gap-3">
        <span className="font-display text-xl font-extrabold text-accent">{t("app.name")}</span>
        <span className="flex items-center gap-2.5 text-sm text-muted">
          {t("onboarding.progress", { step: index + 1, count: STEP_COUNT })}
          <span aria-hidden="true" className="flex gap-1">
            {Array.from({ length: STEP_COUNT }, (_, i) => (
              <span
                key={i}
                className={`h-1.5 w-6 rounded-full ${i <= index ? "bg-accent" : "bg-line"}`}
              />
            ))}
          </span>
        </span>
      </header>
      <main className="flex flex-col gap-6">
        <h1
          ref={heading}
          tabIndex={-1}
          className="font-display text-3xl font-extrabold outline-none md:text-4xl"
        >
          {title}
        </h1>
        {blocked ? <Blocked /> : step.render(draft, change, attempted)}
        {error && (
          <p role="alert" className="font-bold text-accent">
            {t(error)}
          </p>
        )}
        <div className="flex justify-between gap-3">
          {index > 0 || blocked ? (
            <Button onPress={back} className={`${button} border-line bg-white`}>
              {t("onboarding.back")}
            </Button>
          ) : (
            <span />
          )}
          {!blocked && (
            <Button
              onPress={next}
              isDisabled={saving}
              className={`${button} border-accent bg-accent text-white data-[disabled]:opacity-80`}
            >
              {last
                ? saving
                  ? t("onboarding.food.creating")
                  : t("onboarding.food.create")
                : t("onboarding.continue")}
            </Button>
          )}
        </div>
      </main>
    </div>
  );
}
