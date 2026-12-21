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
const ARCHIVED_PREFIX = "(ARC)";

interface Entry {
  food: Food;
  folded: Record<SearchLang, string>;
}

/** Whether `query` starts a word somewhere in `text`. */
function startsWord(text: string, query: string): boolean {
  for (let i = text.indexOf(query); i !== -1; i = text.indexOf(query, i + 1)) {
    if (i === 0 || !/[\p{L}\p{N}]/u.test(text.charAt(i - 1))) return true;
  }
  return false;
}

/**
 * Builds a search index over foods (F10). Foods whose Finnish (Fineli) name starts with
 * "(ARC)" are left out. Ranking: a word starting with the query beats a match inside a word;
 * ties go to the shorter name, then the lower id.
 */
export function createFoodIndex(foods: Food[]): FoodIndex {
  const entries: Entry[] = foods
    .filter((food) => !food.names.fi.startsWith(ARCHIVED_PREFIX))
    .map((food) => ({
      food,
      folded: {
        fi: foldForSearch(food.names.fi),
        sv: foldForSearch(food.names.sv),
        en: foldForSearch(food.names.en),
      },
    }));

  return {
    search(query, lang, opts = {}) {
      const q = foldForSearch(query.trim());
      if (q === "") return [];
      const hits: { food: Food; rank: number; length: number }[] = [];
      for (const { food, folded } of entries) {
        if (opts.ingredientsOnly && food.type !== "FOOD") continue;
        const name = folded[lang];
        if (!name.includes(q)) continue;
        hits.push({ food, rank: startsWord(name, q) ? 0 : 1, length: name.length });
      }
      hits.sort((a, b) => a.rank - b.rank || a.length - b.length || a.food.id - b.food.id);
      return hits.slice(0, opts.limit ?? DEFAULT_LIMIT).map((h) => h.food);
    },
  };
}
