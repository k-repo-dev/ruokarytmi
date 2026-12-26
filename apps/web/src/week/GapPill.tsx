import type { DayStatus } from "@ruokarytmi/core";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { formatDiffPct, formatSigned } from "../format";
import { gapParts } from "./week";

/** What a gap day misses by, e.g. "Protein −14 g"; null when it is on target. */
export function gapText(t: TFunction, lang: string, status: DayStatus): string | null {
  const parts = gapParts(status);
  if (!parts) return null;
  return [
    parts.kcalDiffPct === null
      ? null
      : t("week.kcalOff", { value: formatDiffPct(parts.kcalDiffPct, lang) }),
    parts.proteinDiffG === null
      ? null
      : t("week.proteinOff", { value: formatSigned(parts.proteinDiffG, lang) }),
  ]
    .filter((x) => x !== null)
    .join(" · ");
}

/** "✓ on target", or what the day misses by, in the warning style. */
export function GapPill({ status }: { status: DayStatus }) {
  const { t, i18n } = useTranslation();
  const text = gapText(t, i18n.language, status);
  if (text === null) return <span className="text-xs text-muted">{t("week.onTarget")}</span>;
  return (
    <span className="self-start rounded-full bg-[#fbebd0] px-2 py-0.5 text-xs font-bold text-[#7a4a05]">
      {text}
    </span>
  );
}
