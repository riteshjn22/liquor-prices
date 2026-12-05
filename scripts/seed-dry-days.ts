/**
 * Load the starter dry-day calendar (2026 and 2027) into a database. Entries that already exist are
 * kept as they are, so it is safe to run again.
 *
 *   npm run dry-days:seed                                   database in .env.local (MONGODB_URI)
 *   npm run dry-days:seed -- "mongodb+srv://USER:PASS@cluster0.xxxxx.mongodb.net/"   another database (e.g. Atlas)
 *   npm run dry-days:seed -- --json data/dry-days.json      write a JSON file instead (for mongoimport / Atlas)
 *
 * You can also load it from the website: Admin → Dry Days → "Load starter calendar".
 */
import { config } from "dotenv";
config({ path: ".env.local" });
config();

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { MongoClient } from "mongodb";
import { loadStarterCalendar } from "../src/lib/dry-days-db";
import { seedDryDays } from "../src/lib/dry-days-seed";

const mask = (uri: string) => uri.replace(/\/\/([^:/@]+):([^@]+)@/, "//$1:****@");

async function main() {
  const args = process.argv.slice(2);
  const jsonAt = args.indexOf("--json");
  if (jsonAt >= 0) {
    const out = args[jsonAt + 1] || "data/dry-days-2026-2027.json";
    const entries = seedDryDays();
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, `${JSON.stringify(entries, null, 2)}\n`);
    console.log(`[dry-days] wrote ${entries.length} entries to ${out}`);
    return;
  }

  const uri = args.find((a) => /^mongodb(\+srv)?:\/\//.test(a)) ?? process.env.MONGODB_URI;
  const dbName = process.env.MONGODB_DB || "liquor";
  if (!uri) throw new Error('Set MONGODB_URI in .env.local or pass a connection string: npm run dry-days:seed -- "mongodb+srv://..."');
  console.log(`[dry-days] loading starter calendar into ${mask(uri)} (${dbName})`);
  const client = await new MongoClient(uri, { serverSelectionTimeoutMS: 15_000 }).connect();
  try {
    const r = await loadStarterCalendar(client.db(dbName));
    console.log(`[dry-days] added ${r.inserted}, kept ${r.kept} that were already there (${r.total} in the starter calendar).`);
    // Refresh the live site's cached pages (same settings as `npm run sync`).
    const site = process.env.SITE_URL_FOR_REVALIDATE;
    const secret = process.env.REVALIDATE_SECRET;
    if (r.inserted && site && secret) {
      const res = await fetch(`${site.replace(/\/+$/, "")}/api/revalidate`, { method: "POST", headers: { Authorization: `Bearer ${secret}` } });
      console.log(`[dry-days] refreshed ${site}: HTTP ${res.status}`);
    } else if (r.inserted) {
      console.log("[dry-days] A live site shows them after its next deploy (or set SITE_URL_FOR_REVALIDATE to refresh it now).");
    }
  } finally {
    await client.close();
  }
}

main().catch((err) => {
  console.error(`[dry-days] ${(err as Error).message}`);
  process.exit(1);
});
