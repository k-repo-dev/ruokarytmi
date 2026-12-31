import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { LANGUAGE_STORAGE_KEY, type Language, pickLanguage } from "./language";
import en from "./locales/en.json";
import fi from "./locales/fi.json";
import sv from "./locales/sv.json";

/** The saved language, or null when there is none or the browser blocks `localStorage`. */
function savedLanguage(): string | null {
  try {
    return localStorage.getItem(LANGUAGE_STORAGE_KEY);
  } catch {
    return null;
  }
}

const language = pickLanguage(savedLanguage(), navigator.languages);
document.documentElement.lang = language;

void i18n.use(initReactI18next).init({
  resources: { fi: { translation: fi }, sv: { translation: sv }, en: { translation: en } },
  lng: language,
  fallbackLng: "en",
  interpolation: { escapeValue: false },
});

/**
 * Switches the UI language and keeps the choice for the next visit (U4). When the browser blocks
 * `localStorage`, the choice lasts for this visit only.
 */
export function setLanguage(next: Language): void {
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, next);
  } catch {
    // Not remembered; the language still changes below.
  }
  document.documentElement.lang = next;
  void i18n.changeLanguage(next);
}

export default i18n;
