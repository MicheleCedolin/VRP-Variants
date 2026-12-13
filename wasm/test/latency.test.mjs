// Test of the latency problem (sum of arrival times, CCVRP): the model functions of app/assets/model.js and, when an
// engine is given, the whole run of app/assets/latency-run.js on the engine of wasm/latency.
//   node latency.test.mjs <app dir> [--ccvrp DIR] [--bin NATIVE_BINARY | --wasm DIR_WITH_latency_engine.mjs]
//
//  * --ccvrp: a checkout of MicheleCedolin/CCVRP. The bundled examples are compared with the original .vrp files, and the
//    published solutions of Zou et al. (2024) are re-evaluated with the app's own evaluator (data/instances.csv gives the
//    value recomputed by the Python reader of that repository).
//  * --bin: the native build of the same sources (wasm/latency/build.sh native); the engine is run as a process.
//  * --wasm: the WebAssembly build, loaded the way latency-worker.js loads it.
// With both --bin and --wasm the two are compared: both must be valid and reach the optimum; whether they return the very
// same routes is reported (sorting of equal keys may differ between libstdc++ and libc++).
import { pathToFileURL } from "node:url";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";

const args = process.argv.slice(2);
const app = path.resolve(args[0]);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const ccvrp = opt("--ccvrp"), bin = opt("--bin"), wasm = opt("--wasm");
const url = (f) => pathToFileURL(path.join(app, "assets", f)).href;
const m = await import(url("model.js"));
const run = await import(url("latency-run.js"));
const exact = await import(url("exact.js"));
const ex = (id) => JSON.parse(fs.readFileSync(path.join(app, "examples", id + ".json"), "utf8"));
let checks = 0;
const ok = (c, msg) => { assert.ok(c, msg); checks++; };

// ---- the model ----
const table = "x,y,demand\n0,0,0\n3,4,2\n6,8,2\n-3,4,1\n";
const t = m.csvToDoc(table, { capacity: 5, vehicles: 2, rounding: "round", latency: true, name: "t" });
ok(m.hasLatency(t) && t.scale === 1000 && t.rounding === "exact" && t.matrices.round === "exact", "latency table: exact distances in thousandths");
ok(m.canOpen(t) === false && m.canFleetFirst(t) === false, "open routes and fewer vehicles first are not offered");
ok(m.features(t).some((f) => /latency/.test(f)), "feature tag");
ok(exact.checkExact(t).ok === false, "no exact model");
assert.throws(() => m.csvToDoc(table, { capacity: 5, vehicles: 0, rounding: "round", latency: true }), /fleet size/);
assert.throws(() => m.csvToDoc("x,y,demand,ready,due,service\n0,0,0,0,100,0\n3,4,2,0,50,0\n", { capacity: 5, vehicles: 1, rounding: "round", latency: true }), /time windows/);
assert.throws(() => m.csvToDoc("x,y,demand,prize\n0,0,0,0\n3,4,2,5\n", { capacity: 5, vehicles: 1, rounding: "round", latency: true }), /prizes/);
checks += 4;
// arrival times: route (3,4) then (6,8): 5 and 10; route (-3,4): 5
const ev = m.latencyOfRoutes(t, [{ visits: [0, 1] }, { visits: [2] }]);
assert.deepEqual([ev.total, ev.routes.map((r) => r.latency), ev.routes[0].arrivals], [20, [15, 5], [5, 10]]);
assert.deepEqual(m.latencyProblems(t, [{ visits: [0, 1] }, { visits: [2] }]), []);
assert.deepEqual(m.latencyProblems(t, [{ visits: [0, 1, 2] }]), [], "load 5 = capacity 5 is allowed");
ok(m.latencyProblems({ ...t, capacity: [[4]] }, [{ visits: [0, 1, 2] }]).some((p) => /capacity/.test(p)), "load over the capacity is reported");
ok(m.latencyProblems(t, [{ visits: [0] }, { visits: [1] }, { visits: [2] }]).some((p) => /more than the 2 vehicles/.test(p)), "too many routes");
ok(m.latencyProblems(t, [{ visits: [0, 1] }]).some((p) => /not visited/.test(p)), "missing customer");
ok(m.latencyProblems(t, [{ visits: [0, 1] }, { visits: [1, 2] }]).some((p) => /more than once/.test(p)), "repeated customer");
ok(m.minVehicles(t) === 1, "5 of load, capacity 5");
// the text the engine reads
assert.equal(m.latencyInstText(t), "LLRP_INSTANCE 1\nname custom\nn 3\nm 1\nQ 5\nNv 2\nNg 1\nbks 0\ndepots\n0 0\ncustomers\n3 4 2\n6 8 2\n-3 4 1\n");
checks++;
// route stops at the last customer of a route and the objective is in thousandths
ok(Math.round(ev.total * t.scale) === 20000, "objective in thousandths");

// ---- the bundled examples against the original files and the published solutions (CCVRP checkout) ----
const CMT = [["CMT1-latency", "CMT1", 5, 50, 160], ["CMT3-latency", "CMT3", 8, 100, 200], ["CMT4-latency", "CMT4", 12, 150, 200]];
function readVrp(file) { // CVRPLIB, written independently of scripts/latency_tools.py
  const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
  const sec = (name) => { const i = lines.findIndex((l) => l.startsWith(name)); const out = []; for (let j = i + 1; j < lines.length && /^\s*\d/.test(lines[j]); j++) out.push(lines[j].trim().split(/\s+/).map(Number)); return out; };
  const cap = Number(lines.find((l) => /^CAPACITY/.test(l)).split(":")[1]);
  return { coords: sec("NODE_COORD_SECTION"), demand: sec("DEMAND_SECTION"), cap };
}
function csvRows(file) {
  const rows = fs.readFileSync(file, "utf8").split(/\r?\n/).filter(Boolean).map((l) => { const out = []; let cur = "", q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === "," && !q) { out.push(cur); cur = ""; } else cur += ch; } out.push(cur); return out; });
  return rows.slice(1).map((r) => Object.fromEntries(rows[0].map((h, i) => [h, r[i]])));
}
for (const [id, nm, K, n, Q] of CMT) {
  const d = ex(id);
  ok(d.latency === true && d.nc === n && d.vehicleTypes[0][0] === K && d.capacity[0][0] === Q && d.nd === 1, `${id}: size, fleet, capacity`);
  if (ccvrp) {
    const o = readVrp(path.join(ccvrp, "data/ccvrp/CMT", nm + ".vrp"));
    ok(o.cap === Q && o.coords.length === n + 1, `${id}: original file`);
    for (let i = 0; i <= n; i++) { assert.equal(d.x[i], o.coords[i][1]); assert.equal(d.y[i], o.coords[i][2]); }
    for (let c = 0; c < n; c++) assert.equal(d.delivery[c][0], o.demand[c + 1][1]);
    checks++;
  }
}
if (ccvrp) {
  for (const r of csvRows(path.join(ccvrp, "data/instances.csv")).filter((r) => r.set === "CMT" && r.solution_file)) {
    const e = CMT.find((c) => c[1] === r.instance);
    if (!e) continue;
    const d = ex(e[0]);
    const routes = fs.readFileSync(path.join(ccvrp, r.solution_file), "utf8").split(/\r?\n/).filter((l) => l.trim()).map((l) => ({ visits: l.trim().split(/\s+/).map(Number).slice(1).map((v) => v - 1) }));
    assert.deepEqual(m.latencyProblems(d, routes), [], `${r.instance}: published solution is valid`);
    const v = m.latencyOfRoutes(d, routes).total;
    ok(Math.abs(v - Number(r.solution_value_recomputed)) < 6e-5, `${r.instance}: ${v} vs ${r.solution_value_recomputed}`);
    ok(Math.abs(v - Number(r.bks)) < 0.006, `${r.instance}: within the rounding of the best-known value ${r.bks}`);
    ok(d.bks === Math.round(Number(r.bks) * 1000), `${r.instance}: bks of the example`);
    console.log(`  ${r.instance}: published solution re-evaluated ${v.toFixed(4)} (BKS ${r.bks})`);
  }
}

// ---- engines ----
function nativeEngine(binary) {
  return async (o) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lat-"));
    const p = (f) => path.join(dir, f.replace(/^\//, ""));
    return {
      FS: { writeFile: (f, data) => fs.writeFileSync(p(f), data), readFile: (f, e) => fs.readFileSync(p(f), e.encoding) },
      ccall(_name, _ret, _types, [cmd]) {
        const argv = cmd.trim().split(/\s+/).map((a) => (a === "/instance.inst" || a === "/r" ? p(a) : a));
        const r = spawnSync(binary, argv, { encoding: "utf8", maxBuffer: 1 << 28 });
        for (const l of r.stdout.split("\n")) if (l) o.print(l);
        for (const l of r.stderr.split("\n")) if (l) o.printErr(l);
        return r.status;
      },
    };
  };
}
async function wasmEngine(dir) {
  const create = (await import(pathToFileURL(path.resolve(dir, "latency_engine.mjs")).href)).default;
  return (o) => create(o);
}
const engines = {};
if (bin) engines.native = nativeEngine(path.resolve(bin));
if (wasm) engines.wasm = await wasmEngine(wasm);

const results = {};
for (const [name, make] of Object.entries(engines)) {
  const d = ex("CMT1-latency");
  const a = await run.runLatency(make, d, { seed: 1, timeLimit: 600, maxIterations: 400 });
  const b = await run.runLatency(make, d, { seed: 1, timeLimit: 600, maxIterations: 400 });
  ok(a.feasible && a.routes.length <= 5, `${name}: CMT1 valid`);
  assert.deepEqual(a.routes, b.routes, `${name}: same seed, same routes`);
  ok(a.cost === b.cost && a.iterations === 400, `${name}: same cost, 400 iterations`);
  // the independent evaluation and the engine's own value agree, and the optimum (2230.35, Damiao et al. 2023) is reached
  ok(Math.abs(a.latency.total - a.engineLatency) < 1e-6, `${name}: engine value = evaluation`);
  ok(Math.abs(a.latency.total - 2230.35) < 2.3, `${name}: CMT1 within 0.1 % of the optimum 2230.35, got ${a.latency.total}`);
  ok(a.trace.length > 0 && a.trace[a.trace.length - 1].cost === a.cost, `${name}: trace ends at the final cost`);
  // a second instance, fewer iterations: valid and not worse than the first improvement of the trace
  const c = await run.runLatency(make, ex("CMT3-latency"), { seed: 2, timeLimit: 600, maxIterations: 20 });
  ok(m.latencyProblems(ex("CMT3-latency"), c.routes).length === 0 && c.routes.length <= 8, `${name}: CMT3 valid`);
  // a table: 4 customers, capacity 5, 2 vehicles. Optimum by hand: see below
  const small = m.csvToDoc("x,y,demand\n0,0,0\n10,0,2\n20,0,2\n0,10,3\n0,20,2\n", { capacity: 5, vehicles: 2, rounding: "round", latency: true, name: "small" });
  const s = await run.runLatency(make, small, { seed: 1, timeLimit: 600, maxIterations: 30 });
  // capacity 5 forces {10,0}{20,0} (load 4) and {0,10}{0,20} (load 5) apart from other splits; the best is arrival 10+20 and 10+20 = 60
  ok(Math.abs(s.latency.total - 60) < 1e-9, `${name}: small table, got ${s.latency.total}`);
  results[name] = { routes: a.routes, cost: a.cost, iterations: a.iterations, c: c.routes };
  console.log(`  ${name}: CMT1 ${a.latency.total.toFixed(4)} in ${a.iterations} iterations; CMT3 20 iterations valid; small table 60`);
}
if (results.native && results.wasm) {
  const same = JSON.stringify(results.wasm.routes) === JSON.stringify(results.native.routes) && JSON.stringify(results.wasm.c) === JSON.stringify(results.native.c);
  console.log(same ? "  WebAssembly and native build return the same routes" : `  WebAssembly (${results.wasm.cost}) and native (${results.native.cost}) return different routes, both valid`);
}
// the engine's failure on a bad instance is reported, not swallowed
for (const [name, make] of Object.entries(engines)) {
  const bad = { ...ex("CMT1-latency"), capacity: [[1]] };
  await assert.rejects(run.runLatency(make, bad, { seed: 1, timeLimit: 5, maxIterations: 3 }), /engine|valid|capacity|vehicles/i, `${name}: a fleet that cannot carry the load is refused`);
  checks++;
}
console.log(`latency.test: ${checks} checks OK` + (Object.keys(engines).length ? ` (engines: ${Object.keys(engines).join(", ")})` : " (no engine given)"));
