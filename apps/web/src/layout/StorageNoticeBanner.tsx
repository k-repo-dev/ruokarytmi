import { useSyncExternalStore } from "react";
import { Button } from "react-aria-components";
import { useTranslation } from "react-i18next";
import { storageNotice } from "../storage";

/** The one notice that some saved data couldn't be read (S4). */
export function StorageNoticeBanner() {
  const { t } = useTranslation();
  const shown = useSyncExternalStore(storageNotice.subscribe, storageNotice.shown);
  return (
    <div role="status" className="mx-auto w-full max-w-5xl px-4 empty:hidden">
      {shown && (
        <p className="mt-4 flex items-center gap-3 rounded-2xl bg-honey px-4 py-3 text-ink">
          <span className="flex-1">{t("storage.unreadable")}</span>
          <Button
            onPress={storageNotice.dismiss}
            className="rounded-full px-3 py-1 font-semibold text-ink outline-accent hover:bg-ground focus-visible:outline-2"
          >
            {t("common.close")}
          </Button>
        </p>
      )}
    </div>
  );
}
