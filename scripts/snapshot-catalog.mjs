// Save the live catalogue next to the built site, as the shop's backup copy
// (src/services/backupCatalog.ts). Runs after `npm run build` in the deploy
// workflow. Never fails the deploy: if the API can't be read, the previous
// behaviour (no backup copy) simply stays.
import { writeFile } from "node:fs/promises";

const base = (
  process.env.SNAPSHOT_API_URL ||
  process.env.VITE_API_BASE_URL ||
  ""
).replace(/\/$/, "");
if (!base) {
  console.log("snapshot-catalog: no API address, skipped");
  process.exit(0);
}
try {
  const response = await fetch(
    `${base}/api/v1/products?page_size=48&sort=featured`,
    { signal: AbortSignal.timeout(20_000) },
  );
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const page = await response.json();
  if (!Array.isArray(page.items) || !page.items.length)
    throw new Error("no products");
  const snapshot = { takenAt: new Date().toISOString(), items: page.items };
  await writeFile("dist/catalog-snapshot.json", JSON.stringify(snapshot));
  console.log(`snapshot-catalog: saved ${page.items.length} pieces`);
} catch (error) {
  console.log(`snapshot-catalog: skipped (${error.message})`);
}
