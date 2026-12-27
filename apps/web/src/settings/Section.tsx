import type { ReactNode } from "react";
import { Button } from "react-aria-components";
import { useTranslation } from "react-i18next";
import { primary } from "../styles";

export type SaveState = "idle" | "saving" | "saved" | "failed";

/** One group of settings with its own Save button and what saving does. */
export function Section(props: {
  id: string;
  title: string;
  children: ReactNode;
  /** What saving changes in the plan. */
  impact: ReactNode;
  error: string | null;
  state: SaveState;
  onSave: () => void;
}) {
  const { t } = useTranslation();
  const { id, title, children, impact, error, state, onSave } = props;
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-6 border-t border-line pt-6"
      data-testid={id}
    >
      <h2 id={id} tabIndex={-1} className="font-display text-2xl font-extrabold outline-none">
        {title}
      </h2>
      {children}
      <div className="flex flex-col items-start gap-2.5">
        <div className="text-sm text-muted">{impact}</div>
        <Button className={primary} isDisabled={state === "saving"} onPress={onSave}>
          {t("settings.save")}
        </Button>
        {error && (
          <p role="alert" className="font-bold text-accent">
            {t(error)}
          </p>
        )}
        {state === "failed" && (
          <p role="alert" className="font-bold text-accent">
            {t("data.failed")}
          </p>
        )}
        <p role="status" className="font-bold empty:hidden">
          {state === "saved" ? t("settings.saved") : ""}
        </p>
      </div>
    </section>
  );
}
