import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseRecipeLibrary } from "../recipe-library";
import { unreviewedReport } from "../recipe-report";

const dir = resolve(import.meta.dirname, "../../data/recipes");
const files = Object.fromEntries(
  readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => [f, JSON.parse(readFileSync(resolve(dir, f), "utf8")) as unknown]),
);
console.log(unreviewedReport(parseRecipeLibrary(files)));
