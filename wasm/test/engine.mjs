// Runs the WASM engine on an instance and compares it with the native engine.
//
//   node engine.mjs <vrp_engine.mjs> <instance.txt> <seed> <iters> <native.json> <native_trace.csv>
//
// Exit status 1 when the result or the per-iteration trace differ.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import path from "node:path";

const [modPath, instPath, seedArg, itersArg, nativeJson, nativeTrace] = process.argv.slice(2);
const seed = Number(seedArg);
const iters = Number(itersArg);

const { default: createVrpEngine } = await import(pathToFileURL(path.resolve(modPath)).href);
const M = await createVrpEngine();

// ---- parse the plain-text instance (same format as native_solve.cpp)
// first line: nd nc dims nvt [ns [nx [nvx]]]  (ns = number of pickup-and-delivery requests, optional; nx = 5 when every
// client row ends with prize, required, release time, client group (-1: none) and position in the group; nvx = 3 when every vehicle type ends with the maximum number
// of reloads, the reload depots and the routing profile; with profiles one matrix pair per profile)
const text = readFileSync(instPath, "utf8");
const eol = text.indexOf("\n");
const head = text.slice(0, eol).split(/\s+/).filter(Boolean).map(Number);
const [nd, nc, dims, nvt] = head;
const ns = head[4] ?? 0;
const nx = head[5] ?? 0;
const nvx = head[6] ?? 0;
const tok = text.slice(eol).split(/\s+/).filter(Boolean).map(BigInt);
let at = 0;
const nl = nd + nc + 2 * ns;
const take = (n) => { const a = tok.slice(at, at + n); at += n; return a; };

const xy = [];
for (let i = 0; i < nl; i++) xy.push(take(2));
const x = xy.map((p) => p[0]), y = xy.map((p) => p[1]);
const depot = take(3 * nd).slice();
const client = [], del = [], pick = [], extra = [];
for (let i = 0; i < nc; i++) {
  client.push(...take(3));
  del.push(...take(dims));
  pick.push(...take(dims));
  extra.push(...take(nx));
}
const vt = [], cap = [], vx = [];
for (let t = 0; t < nvt; t++) {
  vt.push(...take(10));
  cap.push(...take(dims));
  vx.push(...take(nvx));
}
const ship = take(ns * (8 + dims));
// one distance and one duration matrix per routing profile (the largest profile of a vehicle type plus one)
let nprof = 1;
for (let t = 0; t < nvt && nvx; t++) nprof = Math.max(nprof, Number(vx[t * nvx + 2]) + 1);
const dist = take(nprof * nl * nl), dur = take(nprof * nl * nl);

// ---- helpers to move int64 arrays into the WASM heap
const alloc = (bytes) => M._malloc(Math.max(bytes, 8));
const putI64 = (arr) => {
  const ptr = alloc(arr.length * 8);
  M.HEAP64.set(BigInt64Array.from(arr), ptr / 8);
  return ptr;
};

const ptrs = [x, y, depot, client, del, pick, ship, vt, cap, dist, dur, extra, vx].map(putI64);
const [px, py, pdepot, pclient, pdel, ppick, pship, pvt, pcap, pdist, pdur, pextra, pvx] = ptrs;

const inst = M._pv_instance_create_x(nd, nc, ns, nl, dims, px, py, pdepot, pclient, pdel, ppick, nx ? pextra : 0, pship,
                                     nvt, pvt, nvx ? pvx : 0, pcap, pdist, pdur);
if (!inst) {
  console.error("instance error:", M.UTF8ToString(M._pv_last_error()));
  process.exit(1);
}

const tracePtr = alloc(iters * 6 * 8);
const res = M._pv_solve_simple(inst, seed, BigInt(iters), 0, tracePtr);
if (!res) {
  console.error("solve error:", M.UTF8ToString(M._pv_last_error()));
  process.exit(1);
}

const trace = Array.from(M.HEAP64.subarray(tracePtr / 8, tracePtr / 8 + iters * 6), Number);
const routes = [];
const nr = M._pv_result_num_routes(res);
for (let r = 0; r < nr; r++) {
  const len = M._pv_result_route_length(res, r);
  const out = alloc(len * 4);
  M._pv_result_route(res, r, out);
  routes.push(Array.from(M.HEAP32.subarray(out / 4, out / 4 + len)));
  M._free(out);
}
const wasm = {
  feasible: M._pv_result_feasible(res),
  cost: Number(M._pv_result_cost(res)),
  distance: Number(M._pv_result_distance(res)),
  iterations: Number(M._pv_result_iterations(res)),
  routes,
};

// ---- compare with the native run
const native = JSON.parse(readFileSync(nativeJson, "utf8"));
const rows = readFileSync(nativeTrace, "utf8").trim().split("\n").slice(1)
  .map((l) => l.split(",").map(Number));
const problems = [];
for (const k of ["feasible", "cost", "distance", "iterations"])
  if (wasm[k] !== native[k]) problems.push(`${k}: wasm=${wasm[k]} native=${native[k]}`);
if (JSON.stringify(wasm.routes) !== JSON.stringify(native.routes)) problems.push("routes differ");
for (let i = 0; i < rows.length; i++) {
  const a = trace.slice(6 * i, 6 * i + 6);
  if (a.some((v, k) => v !== rows[i][k])) {
    problems.push(`trace diverges at iteration ${i + 1}: wasm=${a} native=${rows[i]}`);
    break;
  }
}

const name = path.basename(instPath);
if (problems.length) {
  console.log(`FAIL ${name} seed=${seed} iters=${iters}`);
  for (const p of problems) console.log("  -", p);
  process.exit(1);
}
console.log(`OK   ${name} seed=${seed} iters=${iters} cost=${wasm.cost} routes=${nr}`);
