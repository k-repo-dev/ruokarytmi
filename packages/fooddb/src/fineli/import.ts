import { type Food, type FoodsFile, FoodsFileSchema, type Nutrients } from "../food";
import { decodeFineli, parseFineliCsv, parseFineliNumber, parseRelease } from "./csv";
import { euKcal } from "./energy";

/** Reads one file of the Fineli release by name, e.g. `food.csv`. */
export type FineliReader = (name: string) => Uint8Array;

const LANGS = ["fi", "sv", "en"] as const;

const round2 = (v: number) => Math.round(v * 100) / 100;

function table(read: FineliReader, name: string): Record<string, string>[] {
  return parseFineliCsv(decodeFineli(read(name)));
}

function groupBy<T>(rows: T[], key: (row: T) => number): Map<number, T[]> {
  const groups = new Map<number, T[]>();
  for (const row of rows) {
    const k = key(row);
    const group = groups.get(k);
    if (group) group.push(row);
    else groups.set(k, [row]);
  }
  return groups;
}

const foodId = (row: Record<string, string>) => Number(row.FOODID);

/** Nutrients per 100 g from one food's component rows; a missing or empty value counts as 0. */
function nutrients(rows: Record<string, string>[]): Nutrients {
  const g = new Map<string, number>();
  for (const row of rows) g.set(row.EUFDNAME ?? "", parseFineliNumber(row.BESTLOC ?? "") ?? 0);
  const v = (code: string) => g.get(code) ?? 0;
  const kcal = euKcal({
    proteinG: v("PROT"),
    availableCarbG: v("CHOAVL"),
    fatG: v("FAT"),
    fibreG: v("FIBC"),
    alcoholG: v("ALC"),
    organicAcidsG: v("OA"),
    polyolsG: v("SUGOH"),
  });
  return {
    kcal: round2(kcal),
    proteinG: round2(v("PROT")),
    fatG: round2(v("FAT")),
    carbG: round2(v("CHOAVL")),
    fibreG: round2(v("FIBC")),
    sugarG: round2(v("SUGAR")),
    saltG: round2(v("NACL") / 1000),
    alcoholG: round2(v("ALC")),
  };
}

/**
 * Turns a Fineli release into the foods file (F1–F3, F5, F12): foods sorted by id, measures by
 * unit, diet flags alphabetically, so the same release always gives the same output. Throws if
 * the result fails `FoodsFileSchema`.
 */
export function importFineli(read: FineliReader): FoodsFile {
  const names = Object.fromEntries(
    LANGS.map((lang) => [
      lang,
      new Map(
        table(read, `foodname_${lang.toUpperCase()}.csv`).map((r) => [foodId(r), r.FOODNAME]),
      ),
    ]),
  ) as Record<(typeof LANGS)[number], Map<number, string | undefined>>;
  const values = groupBy(table(read, "component_value.csv"), foodId);
  const units = groupBy(table(read, "foodaddunit.csv"), foodId);
  const diets = groupBy(table(read, "specdiet.csv"), foodId);

  const foods = table(read, "food.csv")
    .map((row): Food => {
      const id = foodId(row);
      const rows = values.get(id);
      return {
        id,
        names: {
          fi: names.fi.get(id) ?? "",
          sv: names.sv.get(id) ?? "",
          en: names.en.get(id) ?? "",
        },
        type: row.FOODTYPE as Food["type"],
        ediblePct: parseFineliNumber(row.EDPORT ?? "") ?? 100,
        process: row.PROCESS ?? "",
        per100g: rows ? nutrients(rows) : null,
        measures: (units.get(id) ?? [])
          .map((u) => ({ unit: u.FOODUNIT ?? "", grams: parseFineliNumber(u.MASS ?? "") ?? 0 }))
          .sort((a, b) => a.unit.localeCompare(b.unit, "en")),
        specdiet: (diets.get(id) ?? [])
          .map((d) => d.SPECDIET ?? "")
          .sort((a, b) => a.localeCompare(b, "en")),
      };
    })
    .sort((a, b) => a.id - b.id);

  return FoodsFileSchema.parse({
    release: parseRelease(decodeFineli(read("descript.txt"))),
    foods,
  });
}

/** Serializes the foods file with a fixed key order and a final newline. */
export function serializeFoods(file: FoodsFile): string {
  const ordered = {
    release: file.release,
    foods: file.foods.map((f) => ({
      id: f.id,
      names: { fi: f.names.fi, sv: f.names.sv, en: f.names.en },
      type: f.type,
      ediblePct: f.ediblePct,
      process: f.process,
      per100g: f.per100g && {
        kcal: f.per100g.kcal,
        proteinG: f.per100g.proteinG,
        fatG: f.per100g.fatG,
        carbG: f.per100g.carbG,
        fibreG: f.per100g.fibreG,
        sugarG: f.per100g.sugarG,
        saltG: f.per100g.saltG,
        alcoholG: f.per100g.alcoholG,
      },
      measures: f.measures.map((m) => ({ unit: m.unit, grams: m.grams })),
      specdiet: [...f.specdiet],
    })),
  };
  return `${JSON.stringify(ordered, null, 2)}\n`;
}

const KJ_PER_KCAL = 4.184;

/**
 * Fineli's own energy per 100 g (ENERC, kJ → kcal, 2 decimals) by food id. Not stored in the
 * foods file; only the ±2% check against the EU-factor kcal uses it.
 */
export function fineliEnergyKcal(read: FineliReader): Record<number, number> {
  const kcal: Record<number, number> = {};
  for (const row of table(read, "component_value.csv")) {
    if (row.EUFDNAME !== "ENERC") continue;
    const kj = parseFineliNumber(row.BESTLOC ?? "");
    if (kj !== null) kcal[foodId(row)] = round2(kj / KJ_PER_KCAL);
  }
  return kcal;
}
