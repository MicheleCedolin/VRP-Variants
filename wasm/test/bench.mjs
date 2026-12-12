// Node (V8) timing of the WASM engine.
//   node bench.mjs <vrp_engine.mjs> <cases.json> <out.json>
// cases.json: [{name, file, iters, repeats, seed}], file relative to cases.json.
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import path from "node:path";
import { runCases } from "./bench-lib.mjs";

const [modPath, casesPath, outPath] = process.argv.slice(2);
const { default: createVrpEngine } = await import(pathToFileURL(path.resolve(modPath)).href);
const M = await createVrpEngine();
const cases = JSON.parse(readFileSync(casesPath, "utf8"));
const dir = path.dirname(casesPath);
const results = await runCases(M, cases, async (f) => readFileSync(path.join(dir, f), "utf8"));
writeFileSync(outPath, JSON.stringify({ env: `node ${process.version}`, results }, null, 1));
for (const r of results)
  console.log(r.name, r.runs.map((x) => (x.ms / 1000).toFixed(2) + "s").join(" "));
