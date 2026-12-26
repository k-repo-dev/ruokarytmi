import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

/** Fails the test on any WCAG 2.2 A or AA violation axe finds on the page as it is now (U8). */
export async function expectNoAxeViolations(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22a", "wcag22aa"])
    .analyze();
  const summary = violations.map((v) => `${v.id}: ${v.help} (${String(v.nodes.length)} nodes)`);
  expect(summary).toEqual([]);
}
