import type { Profile } from "@ruokarytmi/core";
import { type ReactNode, useState } from "react";
import { Button, Form } from "react-aria-components";
import { useTranslation } from "react-i18next";
import { NumberText } from "../onboarding/fields";
import { primary } from "../styles";
import { parseWeight } from "./weight";

/** One weight field with its submit button; `onSubmit` gets only valid weights. */
export function WeightForm(props: {
  label: string;
  submit: string;
  profile: Profile;
  initial?: string;
  className?: string;
  /** Extra buttons before the submit button. */
  children?: ReactNode;
  onSubmit: (kg: number) => void;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState(props.initial ?? "");
  const [error, setError] = useState<string>();
  return (
    <Form
      validationBehavior="aria"
      className={props.className ?? ""}
      onSubmit={(e) => {
        e.preventDefault();
        const weight = parseWeight(text, props.profile);
        if (!weight.ok) {
          setError(weight.error);
          return;
        }
        setText("");
        props.onSubmit(weight.kg);
      }}
    >
      <NumberText
        label={props.label}
        unit="kg"
        decimals
        value={text}
        onChange={(value) => {
          setText(value);
          setError(undefined);
        }}
        error={error && t(error)}
      />
      <div className="flex flex-wrap gap-2">
        {props.children}
        <Button type="submit" className={primary}>
          {props.submit}
        </Button>
      </div>
    </Form>
  );
}
