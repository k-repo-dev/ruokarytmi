import type { ReactNode } from "react";
import { Label, RadioButton, RadioField, RadioGroup, Text } from "react-aria-components";

export const card =
  "relative flex flex-col gap-0.5 rounded-2xl border border-line bg-white px-4 py-3 data-[selected]:border-accent data-[selected]:bg-[#fdf5f6] data-[selected]:ring-1 data-[selected]:ring-accent data-[disabled]:opacity-60";

/** Makes the whole card the click target and draws the focus ring around it. */
export const cardButton =
  "flex cursor-pointer items-start gap-3 font-bold after:absolute after:inset-0 after:rounded-2xl after:outline-accent after:outline-offset-2 data-[disabled]:cursor-not-allowed data-[focus-visible]:after:outline-2";

export const mark =
  "mt-0.5 flex size-5 flex-none items-center justify-center rounded-full border-2 border-muted";

export interface ChoiceOption<T extends string> {
  value: T;
  label: string;
  detail?: string | undefined;
  disabled?: boolean | undefined;
}

/** A labelled group of option cards (radio buttons), as in the onboarding mockup. */
export function Choice<T extends string>(props: {
  label: string;
  description?: ReactNode;
  options: ChoiceOption<T>[];
  value: T | null;
  onChange: (value: T) => void;
  columns?: 1 | 2;
}) {
  const { label, description, options, value, onChange, columns = 2 } = props;
  return (
    <RadioGroup
      value={value}
      onChange={(v) => {
        const picked = options.find((o) => o.value === v);
        if (picked) onChange(picked.value);
      }}
      className="flex flex-col gap-2"
    >
      <Label className="font-display text-lg font-extrabold">{label}</Label>
      {description && (
        <Text slot="description" className="text-sm text-muted">
          {description}
        </Text>
      )}
      <div className={`grid gap-2.5 ${columns === 2 ? "sm:grid-cols-2" : ""}`}>
        {options.map((o) => (
          <RadioField
            key={o.value}
            value={o.value}
            isDisabled={o.disabled ?? false}
            className={card}
          >
            <RadioButton className={cardButton}>
              {({ isSelected }) => (
                <>
                  <span
                    className={`${mark} ${isSelected ? "border-accent" : ""}`}
                    aria-hidden="true"
                  >
                    {isSelected && <span className="size-2.5 rounded-full bg-accent" />}
                  </span>
                  {o.label}
                </>
              )}
            </RadioButton>
            {o.detail && (
              <Text slot="description" className="pl-8 text-sm text-muted">
                {o.detail}
              </Text>
            )}
          </RadioField>
        ))}
      </div>
    </RadioGroup>
  );
}

/** A yes/no question as two option cards. */
export function YesNo(props: {
  label: string;
  value: boolean | null;
  onChange: (value: boolean) => void;
  yes: string;
  no: string;
}) {
  const { label, value, onChange, yes, no } = props;
  return (
    <Choice
      label={label}
      value={value === null ? null : value ? "yes" : "no"}
      onChange={(v) => {
        onChange(v === "yes");
      }}
      options={[
        { value: "yes", label: yes },
        { value: "no", label: no },
      ]}
    />
  );
}

export function Note({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "warn" }) {
  return (
    <p
      className={`rounded-2xl px-4 py-3 ${tone === "warn" ? "bg-honey text-ink" : "bg-white text-muted"}`}
    >
      {children}
    </p>
  );
}
