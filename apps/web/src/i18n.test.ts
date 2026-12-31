import { beforeEach, expect, test, vi } from "vitest";

const root = { lang: "" };
const refuse = () => {
  throw new Error("The operation is insecure.");
};

beforeEach(() => {
  vi.resetModules();
  vi.unstubAllGlobals();
  root.lang = "";
  vi.stubGlobal("document", { documentElement: root });
  vi.stubGlobal("navigator", { languages: ["sv-FI", "en"] });
});

test("the saved language wins over the browser's", async () => {
  vi.stubGlobal("localStorage", { getItem: () => "fi", setItem: refuse });
  const { default: i18n } = await import("./i18n");
  expect(i18n.language).toBe("fi");
  expect(root.lang).toBe("fi");
});

test("a read that throws counts as nothing saved: the browser's language", async () => {
  vi.stubGlobal("localStorage", { getItem: refuse, setItem: refuse });
  const { default: i18n } = await import("./i18n");
  expect(i18n.language).toBe("sv");
  expect(root.lang).toBe("sv");
});

test("no localStorage at all: the browser's language", async () => {
  vi.stubGlobal("localStorage", undefined);
  const { default: i18n } = await import("./i18n");
  expect(i18n.language).toBe("sv");
});

test("a write that throws still changes the language for this visit", async () => {
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: refuse });
  const { default: i18n, setLanguage } = await import("./i18n");
  setLanguage("fi");
  await vi.waitFor(() => {
    expect(i18n.language).toBe("fi");
  });
  expect(root.lang).toBe("fi");
});

test("a chosen language is saved for the next visit", async () => {
  const setItem = vi.fn();
  vi.stubGlobal("localStorage", { getItem: () => null, setItem });
  const { setLanguage } = await import("./i18n");
  setLanguage("en");
  expect(setItem).toHaveBeenCalledWith("ruokarytmi.language", "en");
});
