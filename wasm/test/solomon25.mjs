// Solves the exact model (app/assets/exact.js) on a directory of example documents and prints one JSON line per file.
//   node solomon25.mjs <app dir> <docs dir> [seconds]
// Used by scripts/solomon25_table.py, which compares the optima with the published values.
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const app = path.resolve(process.argv[2]), docs = path.resolve(process.argv[3]), seconds = Number(process.argv[4] || 60);
const dir = path.join(app, "assets/highs");
globalThis.require = createRequire(import.meta.url);
globalThis.__dirname = dir;
const { default: Highs } = await import(pathToFileURL(path.join(dir, "highs.mjs")).href);
const h = await Highs({ locateFile: (f) => path.join(dir, f) });
const X = await import(pathToFileURL(path.join(app, "assets/exact.js")).href);
for (const f of readdirSync(docs).filter((n) => n.endsWith(".json") && n !== "index.json").sort()) {
  const doc = JSON.parse(readFileSync(path.join(docs, f), "utf8"));
  const r = X.solveExact(h, doc, { seconds, limits: { customers: 500, requests: 500 } });
  console.log(JSON.stringify({ id: doc.id, scale: doc.scale, status: r.status, cost: r.cost, lb: r.lb, routes: r.routes ? r.routes.length : null, seconds: +r.seconds.toFixed(2), nodes: r.nodes }));
}
