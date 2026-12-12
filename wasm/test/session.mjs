// App engine layer in Node: the browser's own modules (app/assets/model.js + engine.js) run on a bundled
// example, solving in 37-iteration slices (as the Web Worker does in 100 ms slices), compared with
//   (a) the one-shot pv_solve_simple call through the same instance, and
//   (b) the native C++ engine on the instance exported from the .vrp file.
//
//   node session.mjs <app dir> <example.json> <seed> <iters> <native.json> [out.json] [open|fleet|open+fleet]
// With "open" the document is solved with open routes (client -> depot distances 0), with "fleet" with fewer
// vehicles first (a fixed cost per vehicle, see model.js fleetFirstCost); "open+fleet" is both.
//
// Exit status 1 on any difference. With out.json, appends {id: {cost, routes}} for the UI test.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { pathToFileURL } from "node:url";
import path from "node:path";

const [appDir, docPath, seedArg, itersArg, nativePath, outPath, mode] = process.argv.slice(2);
const seed = Number(seedArg), iters = Number(itersArg);
const assets = path.resolve(appDir, "assets");
const { loadEngine, Session, createInstance, readResult } = await import(pathToFileURL(path.join(assets, "engine.js")).href);

const doc = JSON.parse(readFileSync(docPath, "utf8"));
const flags = new Set((mode ?? "").split("+"));
if (flags.has("open")) doc.open = true;
if (flags.has("fleet")) doc.fleetFirst = true;
const label = doc.id + (doc.open ? " [open]" : "") + (doc.fleetFirst ? " [fleet]" : "");
const M = await loadEngine();

// (a) one-shot
const inst = createInstance(M, doc);
const res1 = M._pv_solve_simple(inst, seed, BigInt(iters), 0, 0);
if (!res1) { console.error("solve error:", M.UTF8ToString(M._pv_last_error())); process.exit(1); }
const oneShot = readResult(M, res1);
M._pv_result_free(res1);
M._pv_instance_free(inst);

// (b) sliced session, reading the snapshot between slices like the worker does
const s = new Session(M, doc, seed);
let slices = 0;
while (s.iterations < iters) {
  s.step(Math.min(37, iters - s.iterations), 0);
  s.snapshot();
  slices++;
}
const sliced = s.snapshot();
const bestCost = s.bestCost;
s.free();

const problems = [];
const same = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) problems.push(what); };
same(sliced, oneShot, "sliced session differs from one-shot");
if ((bestCost ?? null) !== (oneShot.cost ?? null)) problems.push(`session.bestCost ${bestCost} != result cost ${oneShot.cost}`);

const native = JSON.parse(readFileSync(nativePath, "utf8"));
const nativeCost = String(native.cost) === "9223372036854775807" ? null : Number(native.cost);
if (oneShot.feasible !== !!native.feasible) problems.push(`feasible: wasm=${oneShot.feasible} native=${native.feasible}`);
if (oneShot.cost !== nativeCost) problems.push(`cost: wasm=${oneShot.cost} native=${nativeCost}`);
if (oneShot.distance !== Number(native.distance)) problems.push(`distance: wasm=${oneShot.distance} native=${native.distance}`);
if (oneShot.iterations !== Number(native.iterations)) problems.push(`iterations: wasm=${oneShot.iterations} native=${native.iterations}`);
same(oneShot.routes.map((r) => r.visits), native.routes, "routes differ from native");

if (problems.length) {
  console.log(`FAIL ${label} seed=${seed} iters=${iters}`);
  for (const p of problems) console.log("  -", p);
  process.exit(1);
}
console.log(`OK   ${label} seed=${seed} iters=${iters} slices=${slices} cost=${oneShot.cost} routes=${oneShot.routes.length}`);

if (outPath && outPath !== "-") {
  const all = existsSync(outPath) ? JSON.parse(readFileSync(outPath, "utf8")) : {};
  all[doc.id + (doc.open ? ":open" : "") + (doc.fleetFirst ? ":fleet" : "")] = { seed, iters, cost: oneShot.cost, routes: oneShot.routes.length, distance: oneShot.distance };
  writeFileSync(outPath, JSON.stringify(all, null, 1));
}
