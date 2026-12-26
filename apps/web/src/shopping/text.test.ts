import i18next from "i18next";
import { describe, expect, test } from "vitest";
import en from "../locales/en.json";
import fi from "../locales/fi.json";
import sv from "../locales/sv.json";
import type { ShoppingView } from "./list";
import { shoppingText } from "./text";

const i18n = i18next.createInstance();
await i18n.init({
  resources: { fi: { translation: fi }, sv: { translation: sv }, en: { translation: en } },
  lng: "fi",
  interpolation: { escapeValue: false },
});

const view = (names: [string, string, string, string]): ShoppingView => ({
  sections: [
    {
      section: "produce",
      rows: [
        { key: "potatoes", name: names[0], grams: 480, ediblePct: 85 },
        { key: "banana", name: names[1], grams: 380, pieces: 2, ediblePct: 67 },
      ],
    },
  ],
  pantry: [names[2], names[3]],
});
const range = { from: "2026-12-21", to: "2026-12-23" };

describe("shoppingText", () => {
  test("the issue's Finnish example, exactly", () => {
    const t = i18n.getFixedT("fi");
    expect(shoppingText(view(["Perunat", "Banaanit", "Rypsiöljy", "Suola"]), range, t, "fi")).toBe(
      [
        "Ostoslista ma 21.12.–ke 23.12.",
        "",
        "Hedelmät ja vihannekset",
        "- Perunat 480 g",
        "- Banaanit 2 kpl (380 g)",
        "",
        "Tarkista, onko kotona: rypsiöljy, suola",
      ].join("\n"),
    );
  });

  test("Swedish and English follow the same format", () => {
    expect(
      shoppingText(
        view(["Potatis", "Bananer", "Rapsolja", "Salt"]),
        range,
        i18n.getFixedT("sv"),
        "sv",
      ),
    ).toBe(
      [
        "Inköpslista mån 21/12–ons 23/12",
        "",
        "Frukt och grönt",
        "- Potatis 480 g",
        "- Bananer 2 st (380 g)",
        "",
        "Kolla att du har: rapsolja, salt",
      ].join("\n"),
    );
    expect(
      shoppingText(
        view(["Potatoes", "Bananas", "Rapeseed oil", "Salt"]),
        range,
        i18n.getFixedT("en"),
        "en",
      ),
    ).toBe(
      [
        "Shopping list Mon 21 Dec–Wed 23 Dec",
        "",
        "Produce",
        "- Potatoes 480 g",
        "- Bananas 2 pcs (380 g)",
        "",
        "Check you have: rapeseed oil, salt",
      ].join("\n"),
    );
  });

  test("one day shows one date; no pantry, no pantry line; one piece is singular", () => {
    const t = i18n.getFixedT("en");
    const one: ShoppingView = {
      sections: [
        { section: "dairyEggs", rows: [{ key: "eggs", name: "Eggs", grams: 60, pieces: 1 }] },
      ],
      pantry: [],
    };
    expect(shoppingText(one, { from: "2026-12-21", to: "2026-12-21" }, t, "en")).toBe(
      ["Shopping list Mon 21 Dec", "", "Dairy & eggs", "- Eggs 1 pc (60 g)"].join("\n"),
    );
  });
});
