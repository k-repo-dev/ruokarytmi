import type { ReactNode } from "react";
import {
  CheckboxButton,
  CheckboxField,
  CheckboxGroup,
  FieldError,
  Input,
  Label,
  RadioButton,
  RadioField,
  RadioGroup,
  Text,
  TextField,
} from "react-aria-components";

export const card =
  "relative flex flex-col gap-0.5 rounded-2xl border border-line bg-white px-4 py-3 data-[selected]:border-accent data-[selected]:bg-[#fdf5f6] data-[selected]:ring-1 data-[selected]:ring-accent data-[disabled]:border-dashed data-[disabled]:bg-ground data-[disabled]:text-muted";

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
  /** Shown under the options when set. */
  error?: string | undefined;
}) {
  const { label, description, options, value, onChange, columns = 2, error } = props;
  return (
    <RadioGroup
      value={value}
      isInvalid={error !== undefined}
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
      <FieldError className="font-bold text-accent">{error}</FieldError>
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

/** A number typed as text, so a decimal comma works (#4 `parseDecimalInput`). */
export function NumberText(props: {
  label: string;
  unit: string;
  value: string;
  onChange: (value: string) => void;
  error?: string | undefined;
  decimals?: boolean;
}) {
  const { label, unit, value, onChange, error, decimals = false } = props;
  return (
    <TextField
      value={value}
      onChange={onChange}
      isInvalid={error !== undefined}
      className="flex flex-col gap-1.5"
    >
      <Label className="font-bold">{label}</Label>
      <span className="flex items-center gap-2">
        <Input
          inputMode={decimals ? "decimal" : "numeric"}
          autoComplete="off"
          className="min-h-11 w-28 rounded-xl border border-line bg-white px-3 text-lg outline-accent outline-offset-2 focus-visible:outline-2 data-[invalid]:border-accent"
        />
        <span className="text-muted" aria-hidden="true">
          {unit}
        </span>
      </span>
      <FieldError className="text-sm font-bold text-accent">{error}</FieldError>
    </TextField>
  );
}

function CheckMark({ isSelected }: { isSelected: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`mt-0.5 flex size-5 flex-none items-center justify-center rounded-md border-2 ${isSelected ? "border-accent bg-accent text-white" : "border-muted"}`}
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
  );
}

/** One checkbox as an option card, alone or inside `Checks`. */
export function Check(props: {
  label: string;
  detail?: string | undefined;
  value?: string;
  isSelected?: boolean;
  onChange?: (selected: boolean) => void;
}) {
  const { label, detail, value, isSelected, onChange } = props;
  return (
    <CheckboxField
      {...(value === undefined ? {} : { value })}
      {...(isSelected === undefined ? {} : { isSelected })}
      {...(onChange === undefined ? {} : { onChange })}
      className={card}
    >
      <CheckboxButton className={cardButton}>
        {({ isSelected: selected }) => (
          <>
            <CheckMark isSelected={selected} />
            {label}
          </>
        )}
      </CheckboxButton>
      {detail && (
        <Text slot="description" className="pl-8 text-sm text-muted">
          {detail}
        </Text>
      )}
    </CheckboxField>
  );
}

/** A labelled group of checkbox cards. */
export function Checks<T extends string>(props: {
  label: string;
  description?: ReactNode;
  options: { value: T; label: string }[];
  value: T[];
  onChange: (value: T[]) => void;
  columns?: 2 | 3;
  error?: string | undefined;
}) {
  const { label, description, options, value, onChange, columns = 2, error } = props;
  return (
    <CheckboxGroup
      value={value}
      isInvalid={error !== undefined}
      onChange={(next) => {
        onChange(options.filter((o) => next.includes(o.value)).map((o) => o.value));
      }}
      className="flex flex-col gap-2"
    >
      <Label className="font-display text-lg font-extrabold">{label}</Label>
      {description && (
        <Text slot="description" className="text-sm text-muted">
          {description}
        </Text>
      )}
      <div className={`grid gap-2.5 sm:grid-cols-2 ${columns === 3 ? "lg:grid-cols-3" : ""}`}>
        {options.map((o) => (
          <Check key={o.value} value={o.value} label={o.label} />
        ))}
      </div>
      <FieldError className="font-bold text-accent">{error}</FieldError>
    </CheckboxGroup>
  );
}
