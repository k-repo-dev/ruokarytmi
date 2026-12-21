import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { unzipSync } from "fflate";
import { fineliEnergyKcal, importFineli, serializeFoods } from "../fineli/import";

const zipPath = process.argv[2];
if (!zipPath) {
  console.error("usage: pnpm --dir packages/fooddb fineli:import <fineli.zip>");
  process.exit(1);
}

const files = unzipSync(readFileSync(zipPath));
const read = (name: string) => {
  const bytes = files[name];
  if (!bytes) throw new Error(`${name} missing from ${zipPath}`);
  return bytes;
};
const file = importFineli(read);

const out = resolve(import.meta.dirname, "../../data/foods.json");
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, serializeFoods(file));
console.log(`release ${file.release}: ${String(file.foods.length)} foods → ${out}`);

// Fineli's own energy values, for the ±2% test only (#6).
const energyOut = resolve(
  import.meta.dirname,
  `../../test/fixtures/fineli-energy-${file.release}.json`,
);
writeFileSync(energyOut, `${JSON.stringify(fineliEnergyKcal(read), null, 2)}\n`);
console.log(`Fineli energy for the ±2% test → ${energyOut}`);
