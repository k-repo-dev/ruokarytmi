import { Dialog, Heading, Modal, ModalOverlay } from "react-aria-components";
import { useTranslation } from "react-i18next";

/** Shown while a plan is made with generated recipes; it can't be closed until the plan is ready. */
export function PlanningDialog({ isOpen }: { isOpen: boolean }) {
  const { t } = useTranslation();
  return (
    <ModalOverlay
      isOpen={isOpen}
      isKeyboardDismissDisabled
      className="fixed inset-0 z-20 flex items-center justify-center bg-ink/40 p-4"
    >
      <Modal className="w-full max-w-md rounded-2xl bg-ground p-5 shadow-xl">
        <Dialog className="flex flex-col gap-2 outline-none">
          <Heading slot="title" className="font-display text-lg font-extrabold">
            {t("planning.title")}
          </Heading>
          <p>{t("planning.text")}</p>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
