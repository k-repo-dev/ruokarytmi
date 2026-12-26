import type { DayStatus } from "@ruokarytmi/core";
import { useTranslation } from "react-i18next";
import { formatDiffPct, formatSigned } from "../format";
import { gapParts } from "./week";

/** "✓ on target", or what the day misses by, in the warning style. */
export function GapPill({ status }: { status: DayStatus }) {
  const { t, i18n } = useTranslation();
  const parts = gapParts(status);
  if (!parts) return <span className="text-xs text-muted">{t("week.onTarget")}</span>;
  const text = [
    parts.kcalDiffPct === null
      ? null
      : t("week.kcalOff", { value: formatDiffPct(parts.kcalDiffPct, i18n.language) }),
    parts.proteinDiffG === null
      ? null
      : t("week.proteinOff", { value: formatSigned(parts.proteinDiffG, i18n.language) }),
  ]
    .filter((x) => x !== null)
    .join(" · ");
  return (
    <span className="self-start rounded-full bg-[#fbebd0] px-2 py-0.5 text-xs font-bold text-[#7a4a05]">
      {text}
    </span>
  );
}
