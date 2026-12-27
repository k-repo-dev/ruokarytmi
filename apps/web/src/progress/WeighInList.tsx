import type { Profile } from "@ruokarytmi/core";
import { useRef, useState } from "react";
import { Button, Dialog, Heading, Modal, ModalOverlay } from "react-aria-components";
import { useTranslation } from "react-i18next";
import { formatNumber } from "../format";
import type { WeighInRecord } from "../storage";
import { dateOf } from "../today/day";
import { ConfirmDialog } from "../week/ConfirmDialog";
import { card, secondary } from "../styles";
import { WeightForm } from "./WeightForm";
import { weightText } from "./weight";

/** How many weigh-ins the list shows before "Show all". */
const SHORT = 7;

/** Every weigh-in, newest first, to edit or delete. */
export function WeighInList(props: {
  /** Oldest first. */
  weighIns: WeighInRecord[];
  profile: Profile;
  onEdit: (record: WeighInRecord) => void;
  onDelete: (date: string) => Promise<void>;
  today: string;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const [all, setAll] = useState(false);
  const [editing, setEditing] = useState<WeighInRecord | null>(null);
  const [deleting, setDeleting] = useState<WeighInRecord | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const day = (date: string) =>
    new Intl.DateTimeFormat(lang, {
      day: "numeric",
      month: "short",
      // The year only when it isn't this one, so a row fits on a phone.
      ...(date.slice(0, 4) === props.today.slice(0, 4) ? {} : { year: "numeric" }),
      timeZone: "UTC",
    }).format(dateOf(date));
  const newest = [...props.weighIns].reverse();
  const shown = all ? newest : newest.slice(0, SHORT);

  return (
    <section aria-labelledby="weigh-ins" className={card}>
      <h2
        id="weigh-ins"
        ref={heading}
        tabIndex={-1}
        className="mb-1 font-display text-xl font-extrabold outline-none"
      >
        {t("progress.list.title")}
      </h2>
      <ul>
        {shown.map((w) => (
          <li
            key={w.date}
            className="flex min-h-13 flex-wrap items-center gap-x-3 gap-y-1 border-t border-[#f1e9df] py-1.5"
          >
            <span>{day(w.date)}</span>
            <span className="font-bold">
              {t("progress.kg", { value: formatNumber(w.kg, lang, 1) })}
            </span>
            <span className="ml-auto flex gap-2">
              <Button
                className={secondary}
                aria-label={t("progress.list.editDate", { date: day(w.date) })}
                onPress={() => {
                  setEditing(w);
                }}
              >
                {t("progress.list.edit")}
              </Button>
              <Button
                className={secondary}
                aria-label={t("progress.list.deleteDate", { date: day(w.date) })}
                onPress={() => {
                  setDeleting(w);
                }}
              >
                {t("progress.list.delete")}
              </Button>
            </span>
          </li>
        ))}
      </ul>
      {newest.length > SHORT && !all && (
        <Button
          className={`${secondary} mt-2`}
          onPress={() => {
            setAll(true);
            heading.current?.focus();
          }}
        >
          {t("progress.list.all", { count: newest.length })}
        </Button>
      )}

      <ModalOverlay
        isOpen={editing !== null}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
        isDismissable
        className="fixed inset-0 z-20 flex items-center justify-center bg-ink/40 p-4"
      >
        <Modal className="w-full max-w-md rounded-2xl bg-ground p-5 shadow-xl">
          <Dialog className="flex flex-col gap-3 outline-none">
            {editing && (
              <>
                <Heading slot="title" className="font-display text-lg font-extrabold">
                  {t("progress.list.editTitle", { date: day(editing.date) })}
                </Heading>
                <WeightForm
                  label={t("progress.weight")}
                  submit={t("progress.list.save")}
                  profile={props.profile}
                  initial={weightText(editing.kg, lang)}
                  className="flex flex-col gap-4"
                  onSubmit={(kg) => {
                    props.onEdit({ date: editing.date, kg });
                    setEditing(null);
                  }}
                >
                  <Button
                    className={secondary}
                    onPress={() => {
                      setEditing(null);
                    }}
                  >
                    {t("common.cancel")}
                  </Button>
                </WeightForm>
              </>
            )}
          </Dialog>
        </Modal>
      </ModalOverlay>

      <ConfirmDialog
        isOpen={deleting !== null}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
        title={t("progress.list.deleteTitle")}
        confirm={t("progress.list.delete")}
        cancel={t("common.cancel")}
        onConfirm={() => {
          // The deleted row held the focus: move it to the list's heading.
          if (deleting) void props.onDelete(deleting.date).then(() => heading.current?.focus());
        }}
      >
        <p>
          {deleting &&
            t("progress.list.deleteText", {
              date: day(deleting.date),
              kg: formatNumber(deleting.kg, lang, 1),
            })}
        </p>
      </ConfirmDialog>
    </section>
  );
}
