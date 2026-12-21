import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { unzipSync } from "fflate";
import { importFineli, serializeFoods } from "../fineli/import";

const zipPath = process.argv[2];
if (!zipPath) {
  console.error("usage: pnpm --dir packages/fooddb fineli:import <fineli.zip>");
  process.exit(1);
}

const files = unzipSync(readFileSync(zipPath));
const file = importFineli((name) => {
  const bytes = files[name];
  if (!bytes) throw new Error(`${name} missing from ${zipPath}`);
  return bytes;
});

const out = resolve(import.meta.dirname, "../../data/foods.json");
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, serializeFoods(file));
console.log(`release ${file.release}: ${String(file.foods.length)} foods → ${out}`);
