import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { LANGUAGE_STORAGE_KEY, type Language, pickLanguage } from "./language";
import en from "./locales/en.json";
import fi from "./locales/fi.json";
import sv from "./locales/sv.json";

const language = pickLanguage(localStorage.getItem(LANGUAGE_STORAGE_KEY), navigator.languages);
document.documentElement.lang = language;

void i18n.use(initReactI18next).init({
  resources: { fi: { translation: fi }, sv: { translation: sv }, en: { translation: en } },
  lng: language,
  fallbackLng: "en",
  interpolation: { escapeValue: false },
});

/** Switches the UI language and keeps the choice for the next visit (U4). */
export function setLanguage(next: Language): void {
  localStorage.setItem(LANGUAGE_STORAGE_KEY, next);
  document.documentElement.lang = next;
  void i18n.changeLanguage(next);
}

export default i18n;
