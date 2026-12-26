import { LABEL } from "../labels";
import type { PageKey } from "../routes";

/** A page that only shows its heading, until its screen is built (#18–#23). */
export function Placeholder({ page }: { page: PageKey }) {
  return (
    <section>
      <h1 className="font-display text-2xl font-extrabold">{LABEL[page]}</h1>
    </section>
  );
}
