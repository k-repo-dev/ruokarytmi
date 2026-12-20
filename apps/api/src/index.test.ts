import { expect, test } from "vitest";
import pkg from "../package.json" with { type: "json" };
import { PACKAGE_NAME } from "./index";

test("PACKAGE_NAME matches package.json", () => {
  expect(PACKAGE_NAME).toBe(pkg.name);
});
