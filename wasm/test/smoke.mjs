// Loads the WebAssembly build, evaluates the same fixtures as the native build and compares.
// Usage: node wasm/test/smoke.mjs build/wasm/pyvrp_smoke.mjs build/native.json
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const [modulePath, nativePath] = process.argv.slice(2);
if (!modulePath || !nativePath) {
  console.error("usage: node smoke.mjs <module.mjs> <native.json>");
  process.exit(2);
}

const create = (await import(pathToFileURL(resolve(modulePath)).href)).default;
const m = await create();

const wasm = {
  distance: m._pyvrp_smoke_distance(),
  numRoutes: m._pyvrp_smoke_num_routes(),
  feasible: m._pyvrp_smoke_feasible(),
  neighbourCount: m._pyvrp_smoke_neighbour_count(),
  rngFirstSeed1: m._pyvrp_smoke_rng_first(1),
  rngFirstSeed42: m._pyvrp_smoke_rng_first(42),
};
const native = JSON.parse(readFileSync(nativePath, "utf8"));

console.log("native:", JSON.stringify(native));
console.log("wasm  :", JSON.stringify(wasm));

let ok = true;
for (const key of Object.keys(native)) {
  if (wasm[key] !== native[key]) {
    console.error(`MISMATCH ${key}: native=${native[key]} wasm=${wasm[key]}`);
    ok = false;
  }
}
// Independent hand-computed expectations for the fixture (see wasm/src/smoke.cpp).
if (wasm.distance !== 54) { console.error("expected distance 54"); ok = false; }
if (wasm.numRoutes !== 2) { console.error("expected 2 routes"); ok = false; }
if (wasm.feasible !== 1) { console.error("expected a feasible solution"); ok = false; }

console.log(ok ? "PASS: WASM matches native and hand-computed values" : "FAIL");
process.exit(ok ? 0 : 1);
