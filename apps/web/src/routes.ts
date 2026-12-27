/** The app's pages; `tab` ones are in the phone's bottom tab bar (U5). */
export const PAGES = [
  { key: "onboarding", path: "/onboarding", tab: false },
  { key: "today", path: "/today", tab: true },
  { key: "week", path: "/week", tab: true },
  { key: "shopping", path: "/shopping", tab: true },
  { key: "progress", path: "/progress", tab: true },
  { key: "saved", path: "/saved", tab: false },
  { key: "settings", path: "/settings", tab: false },
  { key: "about", path: "/about", tab: false },
  { key: "calculation", path: "/about/calculation", tab: false },
] as const;

export type PageKey = (typeof PAGES)[number]["key"];

export const TAB_PAGES = PAGES.filter((p) => p.tab);
/** Reached from the top bar and the phone header, not the tab bar. */
export const SIDE_PAGES = PAGES.filter((p) => p.key === "saved" || p.key === "settings");
