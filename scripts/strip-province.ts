/**
 * One-off: drop the province code from saved numbers ("WP BAB-1234" -> "BAB-1234").
 * Dry run by default; pass --apply to change the database. Numbers that would clash
 * with another saved bike are skipped and listed.
 *   npx tsx scripts/strip-province.ts [--apply]
 */
import { PrismaClient } from "@prisma/client";
import { normalizeVehicleNumber, withoutProvince } from "../src/lib/vehicle";

const apply = process.argv.includes("--apply");
const db = new PrismaClient();

async function main() {
  const all = await db.vehicle.findMany({ select: { vehicleNumber: true, displayNumber: true } });
  const taken = new Set(all.map((v) => v.vehicleNumber));
  const changes: { from: string; to: string; display: string }[] = [];
  const skipped: string[] = [];
  for (const v of all) {
    const display = withoutProvince(v.displayNumber);
    if (display === v.displayNumber) continue;
    const to = normalizeVehicleNumber(display);
    if (to !== v.vehicleNumber && taken.has(to)) {
      skipped.push(`${v.displayNumber} (would clash with ${display})`);
      continue;
    }
    taken.delete(v.vehicleNumber);
    taken.add(to);
    changes.push({ from: v.vehicleNumber, to, display });
  }
  console.log(`${all.length} saved, ${changes.length} to change, ${skipped.length} skipped`);
  for (const s of skipped) console.log("  skip:", s);
  if (!apply) {
    for (const c of changes.slice(0, 5)) console.log(`  ${c.from} -> ${c.display}`);
    console.log("Dry run only. Add --apply to save.");
    return;
  }
  await db.$transaction(
    changes.map((c) =>
      db.vehicle.update({ where: { vehicleNumber: c.from }, data: { vehicleNumber: c.to, displayNumber: c.display } }),
    ),
  );
  console.log("Done.");
}

main().finally(() => db.$disconnect());
