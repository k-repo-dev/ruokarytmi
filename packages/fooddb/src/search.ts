import type { Food } from "./food";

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

export type SearchLang = "fi" | "sv" | "en";

export interface SearchOptions {
  /** Most results returned; default 20. */
  limit?: number;
  /** Only `type === "FOOD"` (ingredients), no dishes. */
  ingredientsOnly?: boolean;
}

export interface FoodIndex {
  search(query: string, lang: SearchLang, opts?: SearchOptions): Food[];
}

const DEFAULT_LIMIT = 20;

interface Hit {
  food: Food;
  rank: number;
  length: number;
}

/** Word-start matches first, then the shorter name, then the lower id. */
const compareHits = (a: Hit, b: Hit) =>
  a.rank - b.rank || a.length - b.length || a.food.id - b.food.id;
const ARCHIVED_PREFIX = "(ARC)";

/** " " + text with every character that is not a letter or digit turned into a space. */
const spaced = (folded: string) => ` ${folded.replace(/[^\p{L}\p{N}]/gu, " ")}`;

/**
 * Builds a search index over foods (F10). Foods whose Finnish (Fineli) name starts with
 * "(ARC)" are left out. Ranking: a word starting with the query beats a match inside a word;
 * ties go to the shorter name, then the lower id.
 */
export function createFoodIndex(foods: Food[]): FoodIndex {
  const kept = foods.filter((food) => !food.names.fi.startsWith(ARCHIVED_PREFIX));
  // Per language: all folded names, each ended by "\n", so one native indexOf jumps from match to
  // match; `starts` maps a position back to its food, `words` holds the word-start forms.
  const LANGS: SearchLang[] = ["fi", "sv", "en"];
  const index = {} as Record<SearchLang, { joined: string; starts: number[]; words: string[] }>;
  for (const lang of LANGS) {
    const folded = kept.map((food) => foldForSearch(food.names[lang]));
    const starts: number[] = [];
    let offset = 0;
    for (const name of folded) {
      starts.push(offset);
      offset += name.length + 1;
    }
    index[lang] = { joined: `${folded.join("\n")}\n`, starts, words: folded.map(spaced) };
  }

  /** Index of the food whose name contains position `pos` (largest start ≤ pos). */
  const entryAt = (starts: number[], pos: number) => {
    let lo = 0;
    let hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if ((starts[mid] ?? 0) <= pos) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  };

  return {
    search(query, lang, opts = {}) {
      const q = foldForSearch(query.trim());
      if (q === "" || q.includes("\n")) return [];
      const wordStart = spaced(q);
      const limit = opts.limit ?? DEFAULT_LIMIT;
      const { joined, starts, words } = index[lang];
      // The best `limit` hits so far, best first; only these are kept, not every match.
      const top: Hit[] = [];
      for (let pos = joined.indexOf(q); pos !== -1;) {
        const i = entryAt(starts, pos);
        const next = starts[i + 1] ?? joined.length;
        pos = joined.indexOf(q, next);
        const food = kept[i];
        if (!food || (opts.ingredientsOnly && food.type !== "FOOD")) continue;
        const hit: Hit = {
          food,
          rank: (words[i] ?? "").includes(wordStart) ? 0 : 1,
          length: next - (starts[i] ?? 0) - 1,
        };
        const last = top.at(-1);
        if (top.length >= limit && (last === undefined || compareHits(hit, last) >= 0)) continue;
        let at = top.length;
        for (let prev = top[at - 1]; prev && compareHits(hit, prev) < 0; prev = top[at - 1]) at--;
        top.splice(at, 0, hit);
        if (top.length > limit) top.pop();
      }
      return top.map((h) => h.food);
    },
  };
}
