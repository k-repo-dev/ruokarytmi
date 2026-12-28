import { useState } from "react";
import { Button, Dialog, DialogTrigger, Heading, Modal, ModalOverlay } from "react-aria-components";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { PrivacyNote } from "../layout/PrivacyNote";
import { exportFileName, storage } from "../storage";
import { forgetGenerations } from "../ai/generations";

const button =
  "rounded-full px-4 py-2 font-semibold outline-accent outline-offset-2 focus-visible:outline-2";

function download(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 0);
}

/** Export and delete everything the app keeps in this browser (G6). */
export function DataSection() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [failed, setFailed] = useState(false);

  const run = (action: () => Promise<void>) => () => {
    setFailed(false);
    action().catch(() => {
      setFailed(true);
    });
  };
  const exportData = run(async () => {
    download(await storage.exportAll(), exportFileName(new Date()));
  });
  const deleteData = run(async () => {
    await storage.deleteAll();
    forgetGenerations();
    await navigate("/onboarding", { replace: true });
  });

  return (
    <section aria-labelledby="data-title" className="mt-6 rounded-2xl border border-line p-4">
      <h2 id="data-title" className="font-display text-lg font-extrabold">
        {t("data.title")}
      </h2>
      <p className="mt-1 text-muted">
        <PrivacyNote />
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <Button onPress={exportData} className={`${button} border border-line bg-ground`}>
          {t("data.export")}
        </Button>
        <DialogTrigger>
          <Button className={`${button} bg-accent text-ground`}>{t("data.delete")}</Button>
          <ModalOverlay className="fixed inset-0 z-20 flex items-center justify-center bg-ink/40 p-4">
            <Modal className="w-full max-w-md rounded-2xl bg-ground p-5 shadow-xl">
              <Dialog role="alertdialog" className="outline-none">
                {({ close }) => (
                  <>
                    <Heading slot="title" className="font-display text-lg font-extrabold">
                      {t("data.confirmTitle")}
                    </Heading>
                    <p className="mt-2">{t("data.confirmText")}</p>
                    <div className="mt-5 flex justify-end gap-3">
                      <Button onPress={close} className={`${button} border border-line`}>
                        {t("common.cancel")}
                      </Button>
                      <Button
                        onPress={() => {
                          close();
                          deleteData();
                        }}
                        className={`${button} bg-accent text-ground`}
                      >
                        {t("data.confirmDelete")}
                      </Button>
                    </div>
                  </>
                )}
              </Dialog>
            </Modal>
          </ModalOverlay>
        </DialogTrigger>
      </div>
      {failed && (
        <p role="alert" className="mt-3 text-accent">
          {t("data.failed")}
        </p>
      )}
    </section>
  );
}
