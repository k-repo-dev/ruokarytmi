import { release } from "@ruokarytmi/fooddb";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { PrivacyNote } from "../layout/PrivacyNote";
import { card } from "../styles";

const REPO = "https://github.com/k-repo-dev/ruokarytmi";
const link = "font-bold text-accent underline";

/** What the app is, where its food data comes from (F9) and what it is not. */
export function About() {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-5">
      <h1 className="font-display text-3xl font-extrabold md:text-4xl">{t("page.about")}</h1>
      <p>{t("about.intro")}</p>
      <section className={`${card} flex flex-col gap-2`}>
        <h2 className="font-display text-xl font-extrabold">{t("privacy.title")}</h2>
        <PrivacyNote />
      </section>
      <section className={`${card} flex flex-col gap-2`}>
        <h2 className="font-display text-xl font-extrabold">{t("about.medicalTitle")}</h2>
        <p>{t("about.medical")}</p>
        <p>{t("today.footer.mayContain")}</p>
      </section>
      <section className={`${card} flex flex-col gap-2`}>
        <h2 className="font-display text-xl font-extrabold">{t("about.dataTitle")}</h2>
        <p data-testid="attribution">{t("today.footer.fineli", { release })}</p>
        <p>{t("about.dataUse")}</p>
        <ul className="flex flex-wrap gap-x-5 gap-y-2">
          <li>
            <a href="https://fineli.fi" className={link}>
              fineli.fi
            </a>
          </li>
          <li>
            <a href="https://creativecommons.org/licenses/by/4.0/" className={link}>
              CC BY 4.0
            </a>
          </li>
        </ul>
      </section>
      <section className={`${card} flex flex-col gap-2`}>
        <h2 className="font-display text-xl font-extrabold">{t("page.calculation")}</h2>
        <p>{t("about.calculation")}</p>
        <Link to="/about/calculation" className={`${link} self-start`}>
          {t("page.calculation")}
        </Link>
      </section>
      <section className={`${card} flex flex-col gap-2`}>
        <h2 className="font-display text-xl font-extrabold">{t("about.codeTitle")}</h2>
        <p>{t("about.code")}</p>
        <a href={REPO} className={`${link} self-start`}>
          {t("about.repo")}
        </a>
      </section>
    </div>
  );
}
