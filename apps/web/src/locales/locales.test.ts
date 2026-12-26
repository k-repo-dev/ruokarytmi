import { describe, expect, test } from "vitest";
import { LANGUAGES } from "../language";
import en from "./en.json";
import fi from "./fi.json";
import sv from "./sv.json";

const LOCALES: Record<(typeof LANGUAGES)[number], unknown> = { fi, sv, en };

/** Every leaf of a locale as "a.b.c" → value. */
function flatten(tree: unknown, prefix = ""): Map<string, unknown> {
  const out = new Map<string, unknown>();
  if (tree !== null && typeof tree === "object" && !Array.isArray(tree)) {
    for (const [k, v] of Object.entries(tree)) {
      for (const [key, value] of flatten(v, prefix ? `${prefix}.${k}` : k)) out.set(key, value);
    }
  } else {
    out.set(prefix, tree);
  }
  return out;
}

describe("locales (U4)", () => {
  const flat = Object.fromEntries(LANGUAGES.map((l) => [l, flatten(LOCALES[l])]));
  const allKeys = [...new Set(LANGUAGES.flatMap((l) => [...(flat[l]?.keys() ?? [])]))].sort();

  test.each(LANGUAGES)("%s has every key any locale has", (language) => {
    const keys = flat[language];
    expect(allKeys.filter((k) => !keys?.has(k))).toEqual([]);
  });

  test.each(LANGUAGES)("every %s value is a non-empty string", (language) => {
    const bad = [...(flat[language] ?? [])].filter(
      ([, v]) => typeof v !== "string" || v.trim() === "",
    );
    expect(bad.map(([k]) => k)).toEqual([]);
  });

  test("flatten finds nested keys and reports a missing one", () => {
    expect([...flatten({ a: { b: "x", c: { d: "y" } } }).keys()]).toEqual(["a.b", "a.c.d"]);
    const keys = flatten({ a: "x" });
    expect(["a", "b"].filter((k) => !keys.has(k))).toEqual(["b"]);
  });
});
