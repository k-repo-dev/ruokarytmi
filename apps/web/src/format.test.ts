import { expect, test } from "vitest";
import { formatDiffPct, formatGoal, formatNumber, formatSigned } from "./format";

test("numbers and goals follow the language", () => {
  expect(formatNumber(2620.4, "en")).toBe("2,620");
  expect(formatNumber(2620, "fi")).toBe("2\u00a0620");
  expect(formatNumber(1.55, "fi", 2)).toBe("1,55");
  expect(formatGoal(-5, "en")).toBe("-5%");
  expect(formatGoal(10, "en")).toBe("+10%");
  expect(formatGoal(0, "en")).toBe("0%");
  expect(formatGoal(-5, "fi")).toBe("\u22125\u00a0%");
});

test("differences carry their sign", () => {
  expect(formatDiffPct(0.687, "en")).toBe("+0.7%");
  expect(formatDiffPct(-8.396, "fi")).toBe("\u22128,4\u00a0%");
  expect(formatSigned(-10, "en")).toBe("-10");
  expect(formatSigned(-9.6, "en")).toBe("-10");
  expect(formatSigned(0, "en")).toBe("0");
  expect(formatSigned(-0.126, "fi", 2)).toBe("\u22120,13");
  expect(formatSigned(-0.04, "en", 1)).toBe("0.0");
});
