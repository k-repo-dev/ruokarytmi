import { useTranslation } from "react-i18next";
import { NavLink, Outlet } from "react-router";
import { SIDE_PAGES, TAB_PAGES } from "../routes";
import { LanguageSwitch } from "./LanguageSwitch";
import { StorageNoticeBanner } from "./StorageNoticeBanner";

const link = ({ isActive }: { isActive: boolean }) =>
  `rounded-full px-2 py-1.5 text-sm font-semibold md:px-3 md:text-base ${isActive ? "bg-honey text-ink" : "text-muted hover:text-ink"}`;

/**
 * The app frame (U5): from 768 px a top bar with every page; below it a header with Saved and
 * Settings, and a bottom tab bar with Today, Week, Shopping and Progress.
 */
export function Layout() {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-line bg-ground print:hidden">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-2 gap-y-2 px-3 py-3 md:gap-4 md:px-4">
          <NavLink
            to="/today"
            className="font-display text-lg font-extrabold text-accent md:text-xl"
          >
            {t("app.name")}
          </NavLink>
          <nav
            aria-label={t("nav.main")}
            data-testid="top-bar"
            className="ml-auto hidden gap-1 md:flex"
          >
            {[...TAB_PAGES, ...SIDE_PAGES].map((p) => (
              <NavLink key={p.key} to={p.path} className={link}>
                {t(`page.${p.key}`)}
              </NavLink>
            ))}
          </nav>
          <nav
            aria-label={t("nav.more")}
            data-testid="phone-header"
            className="ml-auto flex gap-1 md:hidden"
          >
            {SIDE_PAGES.map((p) => (
              <NavLink key={p.key} to={p.path} className={link}>
                {t(`page.${p.key}`)}
              </NavLink>
            ))}
          </nav>
          <LanguageSwitch />
        </div>
      </header>
      <StorageNoticeBanner />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-6 print:p-0">
        <Outlet />
      </main>
      <nav
        aria-label={t("nav.tabs")}
        data-testid="tab-bar"
        className="fixed inset-x-0 bottom-0 grid grid-cols-4 border-t border-line bg-ground pb-[env(safe-area-inset-bottom)] md:hidden print:hidden"
      >
        {TAB_PAGES.map((p) => (
          <NavLink
            key={p.key}
            to={p.path}
            className={({ isActive }) =>
              `py-3 text-center text-sm font-semibold ${isActive ? "text-accent" : "text-muted"}`
            }
          >
            {t(`page.${p.key}`)}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
