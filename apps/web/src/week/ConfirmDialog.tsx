import type { ReactNode } from "react";
import { Button, Dialog, Heading, Modal, ModalOverlay } from "react-aria-components";

const shape =
  "inline-flex min-h-11 items-center justify-center rounded-full border px-4 font-bold outline-accent outline-offset-2 focus-visible:outline-2";

/** A yes/no question in a modal; Escape and the cancel button close it without acting. */
export function ConfirmDialog(props: {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children: ReactNode;
  confirm: string;
  cancel: string;
  onConfirm: () => void;
}) {
  return (
    <ModalOverlay
      isOpen={props.isOpen}
      onOpenChange={props.onOpenChange}
      isDismissable
      className="fixed inset-0 z-20 flex items-center justify-center bg-ink/40 p-4"
    >
      <Modal className="w-full max-w-md rounded-2xl bg-ground p-5 shadow-xl">
        <Dialog role="alertdialog" className="flex flex-col gap-3 outline-none">
          {({ close }) => (
            <>
              <Heading slot="title" className="font-display text-lg font-extrabold">
                {props.title}
              </Heading>
              {props.children}
              <div className="mt-2 flex flex-wrap justify-end gap-2">
                <Button onPress={close} className={`${shape} border-line bg-white`}>
                  {props.cancel}
                </Button>
                <Button
                  onPress={() => {
                    close();
                    props.onConfirm();
                  }}
                  className={`${shape} border-accent bg-accent text-white`}
                >
                  {props.confirm}
                </Button>
              </div>
            </>
          )}
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
