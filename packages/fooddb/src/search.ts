/**
 * Tokens kept as written when a name is sentence-cased: abbreviations, vitamin letters and
 * brands. `UG` is Fineli's spelling of µg. Add tokens here as they turn up in the data.
 */
const KEEP: Readonly<Record<string, string>> = {
  "A+": "A+",
  ARC: "ARC",
  C: "C",
  D: "D",
  "D-VIT": "D-VIT",
  GNLD: "GNLD",
  HK: "HK",
  K: "K",
  LIDL: "LIDL",
  MR: "MR",
  UG: "µg",
  VL: "VL",
};

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Longest first, so "D-VIT" wins over "D". A token may follow a digit ("1UG") but not a letter.
const KEEP_PATTERN = new RegExp(
  `(?<!\\p{L})(${Object.keys(KEEP)
    .sort((a, b) => b.length - a.length)
    .map(escape)
    .join("|")})(?![\\p{L}\\p{N}])`,
  "giu",
);

/**
 * Display form of a Fineli name, which is all upper case: "OATS, ROLLED, OAT FLAKES" →
 * "Oats, rolled, oat flakes". Tokens in the keep list stay as written; the first letter is
 * upper case.
 */
export function sentenceCase(name: string): string {
  const lower = name.toLowerCase().replace(KEEP_PATTERN, (m) => KEEP[m.toUpperCase()] ?? m);
  return lower.replace(/\p{L}/u, (first) => first.toUpperCase());
}

/** Search form of a text: lower case without accents, so "Päärynä" and "paaryna" match. */
export function foldForSearch(text: string): string {
  return text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
}
