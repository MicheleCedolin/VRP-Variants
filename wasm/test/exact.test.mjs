// Test of the exact model (app/assets/exact.js): HiGHS in Node against a brute-force enumeration on small random
// instances (VRPTW and PDPTW, closed and open routes, rounded and exact distances), the LP file, and the heuristic.
//   node exact.test.mjs <app dir> [--long]
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import path from "node:path";
import assert from "node:assert/strict";
import fs from "node:fs";

const app = path.resolve(process.argv[2]);
const long = process.argv.includes("--long");
const lpDir = (process.argv.find((a) => a.startsWith("--lp-dir=")) || "").slice(9);   // write the models for an independent solver
const dir = path.join(app, "assets/highs");
globalThis.require = createRequire(import.meta.url);   // highs.mjs is the UMD build of highs-js with an ES export
globalThis.__dirname = dir;
const { default: Highs } = await import(pathToFileURL(path.join(dir, "highs.mjs")).href);
const h = await Highs({ locateFile: (f) => path.join(dir, f) });
const X = await import(pathToFileURL(path.join(app, "assets/exact.js")).href);
const M = await import(pathToFileURL(path.join(app, "assets/model.js")).href);

// ---- random instances -----------------------------------------------------------------------------------------------
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }

function makeDoc({ seed, nc = 0, ns = 0, K = 3, open = false, round = "round", tight = 1, cap = 10, fixed = 0 }) {
  const r = rng(seed), ri = (a, b) => a + Math.floor(r() * (b - a + 1));
  const scale = round === "exact" ? 1000 : round === "dimacs" ? 10 : 1;
  const n = 1 + nc + 2 * ns;
  const x = [], y = [];
  for (let i = 0; i < n; i++) { x.push(ri(0, 40)); y.push(ri(0, 40)); }
  x[0] = 20; y[0] = 20;
  const rnd = { round: (d) => Math.round(d), dimacs: (d) => Math.trunc(10 * d), exact: (d) => Math.round(1000 * d) }[round];
  const dd = (i, j) => rnd(Math.hypot(x[i] - x[j], y[i] - y[j]));
  const doc = {
    id: "t" + seed, name: "test " + seed, nd: 1, nc, ns, dims: 1, scale, rounding: round, open,
    x, y, matrices: { formula: "euclid", round },
    depot: [[0, "inf", 0]], client: [], delivery: [], pickup: [], shipments: [],
    vehicleTypes: [[K, 0, 0, fixed * scale, 0, 0, "inf", "inf", 1, 0]], capacity: [[cap]],
  };
  const H = Math.round(scale * 120 * tight);
  doc.vehicleTypes[0][5] = H;
  const window = (loc) => {                       // a window that is reachable from the depot
    const a = dd(0, loc);
    const e = Math.max(0, a + ri(-10, 60) * scale), w = ri(15, 70) * scale;
    return [e, Math.min(H - a, e + w)];
  };
  for (let c = 0; c < nc; c++) {
    const [e, l] = window(1 + c);
    doc.client.push([ri(0, 4) * scale, e, Math.max(e, l)]); doc.delivery.push([ri(1, 5)]); doc.pickup.push([0]);
  }
  for (let q = 0; q < ns; q++) {
    const p = 1 + nc + 2 * q, d = p + 1, amt = ri(1, 5);
    const [e1, l1] = window(p);
    const trip = dd(p, d);
    const e2 = Math.max(0, e1 + ri(0, 20) * scale), l2 = Math.min(H - dd(0, d), e2 + ri(20, 80) * scale);
    doc.shipments.push([e1, Math.max(e1, l1), ri(0, 3) * scale, e2, Math.max(e2, l2), ri(0, 3) * scale, amt]);
  }
  return doc;
}

// ---- brute force: every ordering of the visits, cut into routes at every possible place -------------------------------
function bruteForce(doc) {
  const mats = M.buildMatrices(doc), N = M.numLocations(doc), nd = doc.nd, nc = doc.nc, ns = doc.ns || 0, n = nc + 2 * ns;
  const D = (a, b) => mats.dist[a * N + b], T = (a, b) => mats.dur[a * N + b];
  const veh = doc.vehicleTypes[0], K = veh[0], Qc = doc.capacity[0][0];
  const ends = [veh[5], doc.depot[0][1]].filter((v) => v !== "inf");
  const H = ends.length ? Math.min(...ends) : Infinity;
  const info = (v) => {
    if (v < nc) return { e: doc.client[v][1], l: doc.client[v][2], s: doc.client[v][0], q: doc.delivery[v][0] };
    const k = v - nc, row = doc.shipments[k >> 1], p = k % 2 === 0;
    return p ? { e: row[0], l: row[1], s: row[2], q: row[6] } : { e: row[3], l: row[4], s: row[5], q: -row[6] };
  };
  const inf = Array.from({ length: n }, (_, v) => info(v));
  const routeCost = (vs) => {            // Infinity when infeasible
    let time = Math.max(veh[4], doc.depot[0][0]), prev = -1, load = 0, c = veh[3];
    const seen = new Set();
    for (const v of vs) {
      const a = prev < 0 ? time + T(0, nd + v) : time + inf[prev].s + T(nd + prev, nd + v);
      const b = Math.max(a, inf[v].e);
      if (b > inf[v].l) return Infinity;
      time = b;
      load += inf[v].q;
      if (load > Qc || (ns && load < 0)) return Infinity;
      if (v >= nc && (v - nc) % 2) { if (!seen.has(v - 1)) return Infinity; }
      seen.add(v);
      c += D(prev < 0 ? 0 : nd + prev, nd + v);
      prev = v;
    }
    if (time + inf[prev].s + T(nd + prev, 0) > H) return Infinity;
    return c + D(nd + prev, 0);
  };
  let best = Infinity;
  const perm = [], used = new Array(n).fill(false);
  const evalPerm = () => {
    for (let mask = 0; mask < 1 << (n - 1); mask++) {        // bit i set: a new route starts after position i
      let cost = 0, routes = 1, from = 0, ok = true;
      for (let i = 0; i < n && ok; i++) {
        if (i === n - 1 || (mask >> i) & 1) {
          const c = routeCost(perm.slice(from, i + 1));
          if (!isFinite(c)) ok = false; else cost += c;
          from = i + 1; if (i < n - 1) routes++;
        }
      }
      if (ok && routes <= K && cost < best) best = cost;
    }
  };
  const rec = () => {
    if (perm.length === n) return evalPerm();
    for (let v = 0; v < n; v++) {
      if (used[v]) continue;
      if (v >= nc && (v - nc) % 2 && !used[v - 1]) continue;  // delivery before pickup: never feasible
      used[v] = true; perm.push(v); rec(); perm.pop(); used[v] = false;
    }
  };
  rec();
  return best;
}

// ---- checks -------------------------------------------------------------------------------------------------------
function checkRoutes(doc, routes) {                              // an independent feasibility check of a returned solution
  const mats = M.buildMatrices(doc), N = M.numLocations(doc), nc = doc.nc;
  const veh = doc.vehicleTypes[0], cap = doc.capacity[0][0];
  const ends = [veh[5], doc.depot[0][1]].filter((v) => v !== "inf");
  const H = ends.length ? Math.min(...ends) : Infinity;
  const seen = new Set();
  for (const r of routes) {
    let time = Math.max(veh[4], doc.depot[0][0]), prev = null, load = 0;
    const done = new Set();
    for (const v of r.visits) {
      assert.ok(!seen.has(v), "visit twice"); seen.add(v);
      let e, l, s, q;
      if (v < nc) [s, e, l] = doc.client[v], q = doc.delivery[v][0];
      else { const k = v - nc, row = doc.shipments[k >> 1], p = k % 2 === 0; [e, l, s] = p ? [row[0], row[1], row[2]] : [row[3], row[4], row[5]]; q = p ? row[6] : -row[6]; if (!p) assert.ok(done.has(v - 1), "delivery before its pickup"); }
      const t = prev === null ? mats.dur[0 * N + doc.nd + v] : mats.dur[(doc.nd + prev.v) * N + doc.nd + v] + prev.s;
      time = Math.max(time + t, e); assert.ok(time <= l, "time window");
      load += q; assert.ok(load <= cap && load >= 0, "capacity");
      done.add(v); prev = { v, s };
    }
    assert.ok(time + prev.s + mats.dur[(doc.nd + prev.v) * N + 0] <= H, "return time");
  }
  assert.equal(seen.size, doc.nc + 2 * (doc.ns || 0), "all visits served");
}

let count = 0;
function compare(opts, label) {
  const doc = makeDoc(opts);
  const chk = X.checkExact(doc);
  assert.ok(chk.ok, chk.reason);
  const bf = bruteForce(doc);
  const res = X.solveExact(h, doc, { seconds: 60 });
  count++;
  if (lpDir && res.status === "optimal" && count <= 40) {
    fs.mkdirSync(lpDir, { recursive: true });
    const name = label.replace(/[^A-Za-z0-9]+/g, "_");
    fs.writeFileSync(path.join(lpDir, name + ".lp"), X.writeLP(X.buildModel(doc)));
    fs.writeFileSync(path.join(lpDir, name + ".json"), JSON.stringify({ optimum: res.cost / (doc.scale || 1), kind: X.checkExact(doc).kind }));
  }
  if (!isFinite(bf)) { assert.equal(res.status, "infeasible", `${label}: brute force infeasible, MIP ${res.status} ${res.cost}`); return; }
  assert.equal(res.status, "optimal", `${label}: status ${res.status}`);
  assert.equal(res.cost, bf, `${label}: MIP ${res.cost} vs brute force ${bf}`);
  checkRoutes(doc, res.routes);
  assert.equal(X.routesCost(doc, res.routes), res.cost);
  assert.equal(res.lb, res.cost);
}

const nVRP = long ? 40 : 14, nPD = long ? 24 : 8;
for (let s = 1; s <= nVRP; s++) compare({ seed: s, nc: 4 + (s % 3), K: 1 + (s % 3), open: s % 4 === 0, round: ["round", "dimacs", "exact"][s % 3], cap: 8 + (s % 5) }, `VRPTW seed ${s}`);
for (let s = 1; s <= nPD; s++) compare({ seed: 100 + s, ns: 2 + (s % 3), K: 2 + (s % 2), open: s % 4 === 0, round: ["round", "exact", "dimacs"][s % 3], cap: 5 + (s % 4), fixed: s % 5 === 0 ? 3 : 0 }, `PDPTW seed ${s}`);
console.log(`exact vs brute force: ${count} random instances agree`);

// ---- the LP file ---------------------------------------------------------------------------------------------------
{
  const doc = makeDoc({ seed: 7, nc: 4, K: 2 });
  const mod = X.buildModel(doc), lp = X.writeLP(mod);
  assert.match(lp, /^\\ VRPTW model/);
  assert.ok(lp.includes("\nMinimize\n") && lp.includes("\nSubject To\n") && lp.includes("\nBinaries\n") && lp.endsWith("End\n"));
  const names = new Set(mod.vars.map((v) => v.name));
  assert.equal(names.size, mod.vars.length, "variable names are unique");
  for (const m of lp.matchAll(/\b(x_[a-z0-9_]+|B_[a-z0-9]+|Q_[a-z0-9]+)\b/g)) assert.ok(names.has(m[1]), m[1]);
  console.log(`LP file ${lp.length} bytes, ${mod.vars.length} variables, ${mod.rows.length} rows`);
}

// ---- unsupported cases ---------------------------------------------------------------------------------------------
{
  const doc = makeDoc({ seed: 3, nc: 4 });
  assert.equal(X.checkExact({ ...doc, fleetFirst: true }).ok, false);
  assert.equal(X.checkExact({ ...doc, nd: 2 }).ok, false);
  assert.equal(X.checkExact(makeDoc({ seed: 3, nc: X.LIMITS.customers + 1 })).ok, false);
  assert.equal(X.checkExact({ ...doc, matrices: { formula: "euclid", round: "round", backhaul: true } }).ok, false);
}
console.log("exact.test.mjs: all checks passed");
