// Exact solution of small instances: mixed-integer models of the VRPTW and the PDPTW, solved in the browser with HiGHS
// (WebAssembly, MIT licence, https://highs.dev; highs-js by Ophir Lovasoa) or written as an LP file for any other solver.
// Pure functions, no DOM: used by exact-worker.js, by the tests and by the page (limits, model file).
//
// Notation. A route visits nodes v = 0..n-1 (the "visits" of the engine: customers first, then the pickup and the
// delivery of every request); node v is at location nd + v of the matrices, the depot is location 0. The depot is
// split into a start s and an end e.
//
// VRPTW (customers with demand q_v >= 0, time windows [e_v, l_v], service s_v, capacity Q, K vehicles):
// two-index vehicle-flow model with time and load variables: the vehicle-indexed network-flow model of Kallehauge, Larsen,
// Madsen and Solomon (2005), chapter 3, section 2, with the vehicle index summed out (the vehicles are identical), and the
// big-M load constraints of Ropke, Cordeau and Laporte (2007), equations 12 and 13. (Desrochers, Desrosiers and Solomon 1992
// is a set partitioning model solved by column generation, not this one.)
//   min  sum_(i,j) c_ij x_ij
//   sum_j x_ij = 1,  sum_j x_ji = 1                         every node has one successor and one predecessor
//   B_j >= B_i + s_i + t_ij - M_ij (1 - x_ij)               time propagation, M_ij = max(0, l_i + s_i + t_ij - e_j)
//   Q_j >= Q_i + q_j - W_ij (1 - x_ij)                      load propagation (cumulative demand), W_ij = Q + q_j - lo_j
//   e_j <= B_j <= l_j,  q_j <= Q_j <= Q                     time windows, capacity
//   B_j >= (T_0 + t_sj) x_sj,   B_i + (s_i + t_ie) x_ie <= H   start and return time of the vehicle
//   sum_j x_sj <= K
//
// PDPTW (requests r with pickup p_r, delivery d_r, amount a_r; q_p = +a_r, q_d = -a_r): the model PDPTW1 of Ropke,
// Cordeau and Laporte (2007), section 2, with the same time and load variables, load bounds
// max(0, q_v) <= Q_v <= min(Q, Q + q_v) and W_ij = min(Q, Q + q_i) + q_j - max(0, q_j). Their precedence inequalities
// (4), which make each delivery follow its pickup on the same route, are exponentially many and need a separation
// routine, so they are replaced here by an equivalent compact requirement: for every request r one unit of flow
// f^r goes from p_r to d_r along used arcs (f^r_ij <= x_ij, flow conservation at every node). A used path from the
// pickup to the delivery exists exactly when both are on one route in the right order. The test suite compares the
// model with a brute-force enumeration.
//
// Arcs that cannot be used (time windows, capacity, a delivery before its pickup, a route that starts with a delivery)
// are not created. Cycles that avoid the depot can only exist when travel and service times on them are zero; they
// are cut off by subtour inequalities in a few rounds (solveExact).
//
// Units. The matrices of the document are integers in the instance's solver units (scale 1, 10 or 1000). The model
// divides times and costs by the scale, and loads by their common divisor, so that its numbers stay moderate; the
// objective and the bound are given back in solver units.

import { buildMatrices, hasBackhaulRule, hasGroups, hasLatency, hasPrizes, hasProfiles, hasRelease, hasReloads, numLocations, numShipments } from "./model.js";

const INF = "inf";
const isInf = (v) => v === INF || v === Infinity;
const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a));

export const LIMITS = { customers: 50, requests: 25 };

// ---------------------------------------------------------------------------------------------------------------
// What the exact model covers.
export function checkExact(doc, lim = LIMITS) {
  const no = (reason) => ({ ok: false, reason });
  const ns = numShipments(doc), nc = doc.nc;
  if (hasLatency(doc)) return no("The model is for the distance problem; the latency problem (sum of arrival times) has a different one. Exact methods for it exist in the literature (branch-cut-and-price: Lysgaard and Wøhlk 2014; Damião et al. 2023), and the LLRP Solver has a mixed-integer model for small instances.");
  if (doc.nd !== 1) return no("The exact model has one depot.");
  if (hasProfiles(doc)) return no("Site-dependent vehicles (vehicle types that may serve only some customers) are not modelled.");
  if (doc.vehicleTypes.length !== 1) return no("The exact model has one vehicle type.");
  if (doc.dims !== 1) return no("The exact model has one load dimension.");
  const v = doc.vehicleTypes[0];
  if (v[1] !== 0 || v[2] !== 0) return no("The exact model needs vehicles that start and end at the depot.");
  if (v[9] !== 0) return no("A cost per unit of time is not modelled.");
  if (doc.depot[0][2] !== 0) return no("A service time at the depot is not modelled.");
  if (!isInf(v[6]) || !isInf(v[7])) return no("A shift duration or a distance limit per route is not modelled.");
  if (doc.fleetFirst) return no("Fewer vehicles first is not modelled; untick it to solve the distance problem exactly.");
  if (hasBackhaulRule(doc)) return no("Backhauls are not modelled yet.");
  if (hasPrizes(doc)) return no("Optional customers with prizes are not modelled.");
  if (hasGroups(doc)) return no("Client groups (one customer per group) are not modelled.");
  if (hasRelease(doc)) return no("Release times are not modelled.");
  if (hasReloads(doc)) return no("Several trips per vehicle are not modelled.");
  if (nc > 0 && ns > 0) return no("Customers together with pickup-and-delivery requests are not modelled.");
  if (nc > 0 && doc.pickup.some((p) => p[0] > 0)) return no("Pickups at customers are not modelled.");
  if (ns === 0 && nc > lim.customers) return no(`The exact model is for up to ${lim.customers} customers; this instance has ${nc}.`);
  if (ns > lim.requests) return no(`The exact model is for up to ${lim.requests} requests; this instance has ${ns}.`);
  if (ns === 0 && nc === 0) return no("No customers.");
  return { ok: true, kind: ns ? "PDPTW" : "VRPTW", nodes: nc + 2 * ns };
}

// ---------------------------------------------------------------------------------------------------------------
// Model data: per node windows, service, load change; arc list.
function nodeData(doc, matrices) {
  const { nd, nc } = doc, ns = numShipments(doc), n = nc + 2 * ns, N = numLocations(doc);
  const tu = doc.scale || 1;
  const veh = doc.vehicleTypes[0];
  const T0 = Math.max(veh[4], doc.depot[0][0]) / tu;      // earliest start of a route
  const ends = [veh[5], doc.depot[0][1]].filter((v) => !isInf(v));
  const horizonRaw = ends.length ? Math.min(...ends) : null;     // latest return to the depot
  const e = new Array(n), l = new Array(n), s = new Array(n), q = new Array(n);
  const label = new Array(n), kind = new Array(n); // kind: "c", "p" or "d"
  let maxL = 0;
  for (let v = 0; v < n; v++) {
    let ev, lv, sv, qv;
    if (v < nc) {
      [sv, ev, lv] = doc.client[v];
      qv = doc.delivery[v][0];
      label[v] = "c" + (v + 1); kind[v] = "c";
    } else {
      const k = v - nc, r = k >> 1, row = doc.shipments[r], isP = k % 2 === 0;
      [ev, lv, sv] = isP ? [row[0], row[1], row[2]] : [row[3], row[4], row[5]];
      qv = isP ? row[6] : -row[6];
      label[v] = (isP ? "p" : "d") + (r + 1); kind[v] = isP ? "p" : "d";
    }
    e[v] = ev / tu; s[v] = sv / tu; q[v] = qv;
    l[v] = isInf(lv) ? Infinity : lv / tu;
    if (isFinite(l[v])) maxL = Math.max(maxL, l[v]);
  }
  const dist = matrices.dist, dur = matrices.dur;
  const t = (a, b) => dur[(nd + a) * N + (nd + b)] / tu;      // between nodes
  const tS = (b) => dur[0 * N + nd + b] / tu;                 // start -> node
  const tE = (a) => dur[(nd + a) * N + 0] / tu;               // node -> end
  let H;
  if (horizonRaw !== null) H = horizonRaw / tu;
  else {                                                       // no horizon given: any schedule fits into this
    let sum = maxL;
    for (let v = 0; v < n; v++) { let mx = tE(v); for (let w = 0; w < n; w++) mx = Math.max(mx, t(v, w)); sum += s[v] + mx; }
    H = sum;
  }
  for (let v = 0; v < n; v++) { if (!isFinite(l[v]) || l[v] > H) l[v] = H; e[v] = Math.max(e[v], T0); }

  // loads, scaled by their common divisor
  const Qraw = doc.capacity[0][0];
  let g = Qraw;
  for (const x of q) g = gcd(g, Math.abs(x));
  if (!g) g = 1;
  const cap = Qraw / g, qs = q.map((x) => x / g);
  return { nd, nc, ns, n, N, tu, T0, H, e, l, s, q: qs, cap, loadUnit: g, label, kind, t, tS, tE, veh, dist };
}

function buildArcs(D) {
  const { n, e, l, s, q, cap, kind, nc, t, tS, tE, H, T0 } = D;
  const pdp = D.ns > 0;
  const lo = (v) => (pdp ? Math.max(0, q[v]) : q[v]);
  const hi = (v) => (pdp ? Math.min(cap, cap + q[v]) : cap);
  const eps = 1e-9;
  const pairOf = (v) => (v >= nc ? nc + ((v - nc) ^ 1) : -1);
  const start = [], end = [], arcs = [];
  for (let v = 0; v < n; v++) {
    if (kind[v] === "d") { /* a route cannot start with a delivery */ } else if (T0 + tS(v) <= l[v] + eps) start.push(v);
    if (kind[v] !== "p" && e[v] + s[v] + tE(v) <= H + eps) end.push(v);
    for (let w = 0; w < n; w++) {
      if (w === v) continue;
      if (e[v] + s[v] + t(v, w) > l[w] + eps) continue;             // time windows
      if (pdp) {
        if (kind[v] === "d" && kind[w] === "p" && pairOf(v) === w) continue;  // delivery before its own pickup
        if (q[w] > 0 && Math.max(0, q[v]) + q[w] > cap) continue;   // capacity
      } else if (q[v] + q[w] > cap) continue;
      arcs.push([v, w]);
    }
  }
  return { start, end, arcs, lo, hi };
}

const num = (v) => {
  if (Number.isInteger(v)) return String(v);
  const s = v.toPrecision(12);
  return s.includes("e") ? Number(s).toFixed(12) : String(Number(s));
};

// ---------------------------------------------------------------------------------------------------------------
// The model: {vars: [{name, type: "B" | "C", lb, ub, cost}], rows: [{name, idx, val, lo, hi}], ...}.
export function buildModel(doc, matrices = buildMatrices(doc), lim = LIMITS) {
  const chk = checkExact(doc, lim);
  if (!chk.ok) throw new Error(chk.reason);
  const D = nodeData(doc, matrices);
  const { n, nd, N, tu, e, l, s, q, cap, label, kind, nc, t, tS, tE, H, T0, veh } = D;
  const A = buildArcs(D);
  const pdp = D.ns > 0;
  const unit = veh[8], fixed = veh[3];
  const dist = matrices.dist;
  const dS = (v) => (unit * dist[0 * N + nd + v]) / tu, dE = (v) => (unit * dist[(nd + v) * N + 0]) / tu;
  const dN = (a, b) => (unit * dist[(nd + a) * N + (nd + b)]) / tu;

  const vars = [], rows = [];
  const add = (name, type, lb, ub, cost) => { vars.push({ name, type, lb, ub, cost }); return vars.length - 1; };
  const row = (name, idx, val, lo, hi) => rows.push({ name, idx, val, lo, hi });

  const xs = new Map(), xe = new Map(), xa = new Map();           // variable index of start, end and node arcs
  const key = (a, b) => a * n + b;
  const fx = fixed / tu;
  for (const v of A.start) xs.set(v, add(`x_s_${label[v]}`, "B", 0, 1, dS(v) + fx));
  for (const [a, b] of A.arcs) xa.set(key(a, b), add(`x_${label[a]}_${label[b]}`, "B", 0, 1, dN(a, b)));
  for (const v of A.end) xe.set(v, add(`x_${label[v]}_e`, "B", 0, 1, dE(v)));
  const B = [], Q = [];
  for (let v = 0; v < n; v++) B.push(add(`B_${label[v]}`, "C", e[v], l[v], 0));
  for (let v = 0; v < n; v++) Q.push(add(`Q_${label[v]}`, "C", A.lo(v), A.hi(v), 0));

  const out = Array.from({ length: n }, () => []), inn = Array.from({ length: n }, () => []);
  for (const [a, b] of A.arcs) { const k = xa.get(key(a, b)); out[a].push(k); inn[b].push(k); }
  for (let v = 0; v < n; v++) {
    const o = out[v].slice(), i = inn[v].slice();
    if (xe.has(v)) o.push(xe.get(v));
    if (xs.has(v)) i.push(xs.get(v));
    row(`out_${label[v]}`, o, o.map(() => 1), 1, 1);
    row(`in_${label[v]}`, i, i.map(() => 1), 1, 1);
  }
  // fleet size; at least as many routes as the capacity needs
  const sIdx = [...xs.values()];
  const K = Math.min(veh[0], n);
  const qpos = q.reduce((a, b) => a + Math.max(0, b), 0);
  const need = Math.max(1, pdp ? 1 : Math.ceil(qpos / cap - 1e-9));
  row("fleet", sIdx, sIdx.map(() => 1), need, K);

  // time and load propagation
  for (const [a, b] of A.arcs) {
    const k = xa.get(key(a, b));
    const M = Math.max(0, l[a] + s[a] + t(a, b) - e[b]);
    row(`time_${label[a]}_${label[b]}`, [B[b], B[a], k], [1, -1, -M], s[a] + t(a, b) - M, Infinity);
    const W = A.hi(a) + q[b] - A.lo(b);
    row(`load_${label[a]}_${label[b]}`, [Q[b], Q[a], k], [1, -1, -W], q[b] - W, Infinity);
  }
  for (const [v, k] of xs) row(`tstart_${label[v]}`, [B[v], k], [1, -(T0 + tS(v))], 0, Infinity);
  for (const [v, k] of xe) row(`tend_${label[v]}`, [B[v], k], [1, s[v] + tE(v)], -Infinity, H);

  // pairing: one unit of flow from every pickup to its delivery along used arcs
  if (pdp) {
    for (let r = 0; r < D.ns; r++) {
      const p = nc + 2 * r, d = p + 1;
      const f = new Map();
      for (const [a, b] of A.arcs) {
        const k = add(`f${r + 1}_${label[a]}_${label[b]}`, "C", 0, 1, 0);
        f.set(key(a, b), k);
        row(`fcap${r + 1}_${label[a]}_${label[b]}`, [k, xa.get(key(a, b))], [1, -1], -Infinity, 0);
      }
      for (let v = 0; v < n; v++) {
        const idx = [], val = [];
        for (const [a, b] of A.arcs) {
          if (a === v) { idx.push(f.get(key(a, b))); val.push(1); }
          if (b === v) { idx.push(f.get(key(a, b))); val.push(-1); }
        }
        const rhs = v === p ? 1 : v === d ? -1 : 0;
        row(`fflow${r + 1}_${label[v]}`, idx, val, rhs, rhs);
      }
    }
  }

  const comment = [
    `${chk.kind} model of "${doc.name || doc.id}": ${n} nodes, ${A.arcs.length} arcs, ${K} vehicles of capacity ${num(cap)}${D.loadUnit !== 1 ? ` (loads divided by ${D.loadUnit})` : ""}.`,
    `Times and costs are in units of 1/${tu} of the solver units of the instance${tu === 1 ? "" : ` (divide the document values by ${tu})`}.`,
    pdp ? "Pickup-and-delivery model PDPTW1 of Ropke, Cordeau and Laporte (2007) with the precedence inequalities replaced by one unit of flow from each pickup to its delivery."
        : "Two-index vehicle-flow model of Kallehauge, Larsen, Madsen and Solomon (2005).",
  ];
  return { vars, rows, comment, D, A, xs, xe, xa, B, Q, key, n, kindOfModel: pdp ? "PDPTW" : "VRPTW" };
}

// ---------------------------------------------------------------------------------------------------------------
// LP file (CPLEX LP format).
export function writeLP(M, extraRows = []) {
  const out = [], rows = M.rows.concat(extraRows);
  for (const c of M.comment || []) out.push("\\ " + c);
  out.push("\\ Written by VRP-Variants (https://github.com/MicheleCedolin/VRP-Variants). Solve it with any MIP solver, e.g. highs model.lp or gurobi_cl model.lp");
  const terms = (idx, val) => {
    const parts = idx.map((c, k) => (val[k] < 0 ? "- " : "+ ") + (Math.abs(val[k]) === 1 ? "" : num(Math.abs(val[k])) + " ") + M.vars[c].name);
    const lines = [];
    for (let k = 0; k < parts.length; k += 8) lines.push(parts.slice(k, k + 8).join(" "));
    return lines.join("\n   ") || "0 " + M.vars[0].name;
  };
  out.push("Minimize");
  const oi = [], ov = [];
  M.vars.forEach((v, c) => { if (v.cost !== 0) { oi.push(c); ov.push(v.cost); } });
  out.push(" obj: " + terms(oi, ov));
  out.push("Subject To");
  rows.forEach((r, k) => {
    const nm = r.name || "cut" + (k + 1), body = terms(r.idx, r.val);
    if (r.lo === r.hi) out.push(` ${nm}: ${body} = ${num(r.lo)}`);
    else {
      if (isFinite(r.lo)) out.push(` ${nm}${isFinite(r.hi) ? "_lo" : ""}: ${body} >= ${num(r.lo)}`);
      if (isFinite(r.hi)) out.push(` ${nm}${isFinite(r.lo) ? "_hi" : ""}: ${body} <= ${num(r.hi)}`);
    }
  });
  out.push("Bounds");
  for (const v of M.vars) if (v.type !== "B") out.push(` ${num(v.lb)} <= ${v.name} <= ${isFinite(v.ub) ? num(v.ub) : "+inf"}`);
  const bin = M.vars.filter((v) => v.type === "B").map((v) => v.name);
  if (bin.length) { out.push("Binaries"); for (let k = 0; k < bin.length; k += 10) out.push(" " + bin.slice(k, k + 10).join(" ")); }
  out.push("End");
  return out.join("\n") + "\n";
}

// ---------------------------------------------------------------------------------------------------------------
// Solutions: values <-> routes. Routes are lists of visits (the engine's encoding).
export function decode(M, values) {
  const { xs, xe, xa, n } = M;
  const next = new Array(n).fill(-1), starts = [], ends = new Set();
  for (const [v, k] of xs) if (values[k] > 0.5) starts.push(v);
  for (const [v, k] of xe) if (values[k] > 0.5) ends.add(v);
  for (const [kk, k] of xa) if (values[k] > 0.5) next[Math.floor(kk / n)] = kk % n;
  const routes = [], seen = new Array(n).fill(false);
  for (const v0 of starts) {
    const visits = [];
    for (let v = v0; v !== -1 && !seen[v]; v = next[v]) { seen[v] = true; visits.push(v); if (ends.has(v) && next[v] === -1) break; }
    routes.push({ vehicleType: 0, visits });
  }
  // nodes not on a route from the depot: cycles
  const cycles = [];
  for (let v = 0; v < n; v++) {
    if (seen[v]) continue;
    const cyc = [];
    for (let w = v; w !== -1 && !seen[w]; w = next[w]) { seen[w] = true; cyc.push(w); }
    cycles.push(cyc);
  }
  return { routes, cycles };
}

// Cost of routes in solver units, from the matrices the engine uses (distance cost and fixed cost per vehicle).
export function routesCost(doc, routes, matrices = buildMatrices(doc)) {
  const N = numLocations(doc), nd = doc.nd, veh = doc.vehicleTypes[0];
  let c = 0;
  for (const r of routes) {
    if (!r.visits.length) continue;
    let p = 0;
    for (const v of r.visits) { c += veh[8] * matrices.dist[p * N + nd + v]; p = nd + v; }
    c += veh[8] * matrices.dist[p * N + 0] + veh[3];
  }
  return c;
}

// Values of all variables for a given set of routes (to hand HiGHS a starting solution); null when the routes
// violate a time window, the capacity or the pairing of the model.
export function startValues(M, routes) {
  const { vars, D, xs, xe, xa, B, Q, key, n } = M;
  const { e, l, s, q, cap, t, tS, tE, T0, H, nc } = D;
  const pdp = D.ns > 0, eps = 1e-6;
  const val = new Array(vars.length).fill(0);
  const seen = new Set();
  for (const r of routes) {
    if (!r.visits.length) continue;
    let prev = -1, time = T0, load = pdp ? 0 : 0;
    const vs = r.visits;
    if (!pdp) load = 0;
    for (let i = 0; i < vs.length; i++) {
      const v = vs[i];
      if (seen.has(v)) return null;
      seen.add(v);
      const arrive = i === 0 ? time + tS(v) : time + s[prev] + t(prev, v);
      const b = Math.max(arrive, e[v]);
      if (b > l[v] + eps) return null;
      time = b;
      load += q[v];
      if (load > cap + eps || load < -eps) return null;
      val[B[v]] = b; val[Q[v]] = load;
      if (i === 0) { if (!xs.has(v)) return null; val[xs.get(v)] = 1; }
      else { const k = xa.get(key(prev, v)); if (k === undefined) return null; val[k] = 1; }
      prev = v;
    }
    if (time + s[prev] + tE(prev) > H + eps) return null;
    if (!xe.has(prev)) return null;
    val[xe.get(prev)] = 1;
    if (pdp) {  // flow of every request along the route between its pickup and its delivery
      for (let i = 0; i < vs.length; i++) {
        const v = vs[i];
        if (v < nc || (v - nc) % 2) continue;
        const rq = (v - nc) >> 1, d = v + 1, j = vs.indexOf(d);
        if (j < i) return null;
        for (let m = i; m < j; m++) {
          const idx = M.vars.findIndex((x) => x.name === `f${rq + 1}_${D.label[vs[m]]}_${D.label[vs[m + 1]]}`);
          if (idx < 0) return null;
          val[idx] = 1;
        }
      }
    }
  }
  if (seen.size !== n) return null;
  return val;
}

// ---------------------------------------------------------------------------------------------------------------
// Solving with HiGHS (the module of highs-js, see exact-worker.js). Reports through o.report / o.incumbent.
function toHighs(M, h) {
  const nr = M.rows.length, starts = new Int32Array(nr + 1);
  let nz = 0;
  M.rows.forEach((r, k) => { starts[k] = nz; nz += r.idx.length; });
  starts[nr] = nz;
  const indices = new Int32Array(nz), values = new Float64Array(nz);
  let p = 0;
  M.rows.forEach((r) => { for (let k = 0; k < r.idx.length; k++) { indices[p] = r.idx[k]; values[p++] = r.val[k]; } });
  const hi = h.infinity, fix = (x) => (x === Infinity ? hi : x === -Infinity ? -hi : x);
  return {
    numCols: M.vars.length, numRows: nr,
    colCost: Float64Array.from(M.vars, (v) => v.cost), colLower: Float64Array.from(M.vars, (v) => fix(v.lb)), colUpper: Float64Array.from(M.vars, (v) => fix(v.ub)),
    rowLower: Float64Array.from(M.rows, (r) => fix(r.lo)), rowUpper: Float64Array.from(M.rows, (r) => fix(r.hi)),
    matrix: { format: "csr", numRows: nr, numCols: M.vars.length, starts, indices, values },
    integrality: Int32Array.from(M.vars, (v) => (v.type === "C" ? 0 : 1)),
  };
}

function subtourRow(M, cycle) {
  const idx = [];
  for (const a of cycle) for (const b of cycle) { const k = M.xa.get(M.key(a, b)); if (k !== undefined) idx.push(k); }
  return { name: "sub_" + cycle.map((v) => M.D.label[v]).join("_"), idx, val: idx.map(() => 1), lo: -Infinity, hi: cycle.length - 1 };
}

export function solveExact(h, doc, o = {}) {
  const matrices = o.matrices || buildMatrices(doc);
  const M = buildModel(doc, matrices, o.limits || LIMITS), tu = doc.scale || 1;
  const t0 = Date.now();
  const model = h.createModel(toHighs(M, h));
  const S = h.constants.modelStatus, cb = h.constants.callbackType;
  let best = null, lbSeen = -Infinity, lastReport = 0, rounds = 0, status = "", proven = false, lb = -Infinity, nodes = 0;
  const limit = (o.seconds || 60) * 1000;
  try {
    model.options.set({ output_flag: false, time_limit: o.seconds || 60, mip_rel_gap: 1e-6 });
    model.options.set("mip_abs_gap", (0.5 / tu) * (1 - 1e-6));    // costs are multiples of 1/scale: a gap below one unit proves optimality
    if (o.start) {
      const v = startValues(M, o.start);
      if (v) {
        try { model.setSolution({ colValue: v }); best = { routes: o.start }; if (o.incumbent) o.incumbent(o.start, routesCost(doc, o.start, matrices), "start"); } catch (e) { /* rejected: solve without it */ }
      }
    }
    const progress = (d, force) => {
      if (isFinite(d.mip_dual_bound)) lbSeen = Math.max(lbSeen, d.mip_dual_bound);
      const now = Date.now();
      if (o.report && (force || now - lastReport > 250)) {
        lastReport = now;
        const ub = isFinite(d.mip_primal_bound) && d.mip_primal_bound < 1e20 ? d.mip_primal_bound : Infinity;
        o.report({ lb: lbSeen * tu, ub: ub * tu, nodes: Number(d.mip_node_count || 0), seconds: (now - t0) / 1000 });
      }
    };
    const run = () => {
      model.run({
        [cb.mipImprovingSolution](ev) {
          progress(ev.data, true);
          if (ev.data.mip_solution && o.incumbent) {
            const dec = decode(M, ev.data.mip_solution);
            if (!dec.cycles.length) o.incumbent(dec.routes, routesCost(doc, dec.routes, matrices), "highs");
          }
        },
        [cb.mipLogging](ev) { progress(ev.data, false); },
        [cb.mipInterrupt](ev) { progress(ev.data, false); if (o.shouldStop && o.shouldStop()) ev.interrupt(); },
      });
    };
    for (;;) {
      model.options.set("time_limit", Math.max(1, (limit - (Date.now() - t0)) / 1000));
      run();
      const st = model.getModelStatus();
      nodes += Number(model.info.get("mip_node_count") || 0);
      let dec = null;
      try {
        const cv = model.getSolution().colValue;
        if (cv && cv.length === M.vars.length && model.info.get("primal_solution_status") === 2) dec = decode(M, cv);
      } catch (e) { dec = null; }
      if (dec && dec.cycles.length && rounds < 8 && st === S.optimal) {   // zero-length cycles: cut them off and solve again
        for (const c of dec.cycles) {
          const r = subtourRow(M, c);
          model.addRow(-h.infinity, r.hi, { indices: Int32Array.from(r.idx), values: Float64Array.from(r.val) });
        }
        rounds++;
        continue;
      }
      if (dec && !dec.cycles.length) best = { routes: dec.routes };
      const dual = Number(model.info.get("mip_dual_bound"));
      lb = isFinite(dual) ? dual : lbSeen;
      proven = st === S.optimal && !!dec && !dec.cycles.length;
      status = proven ? "optimal" : st === S.infeasible ? "infeasible" : st === S.timeLimit ? "time limit" : st === S.interrupted ? "stopped" : "status " + st;
      break;
    }
    const cost = best ? routesCost(doc, best.routes, matrices) : null;
    let lbUnits = isFinite(lb) ? Math.ceil(lb * tu - 1e-6) : null;
    if (proven && cost !== null) lbUnits = cost;
    return {
      status, proven, routes: best ? best.routes : null, cost, lb: lbUnits,
      gap: cost !== null && lbUnits !== null && cost > 0 ? Math.max(0, (cost - lbUnits) / cost) : null,
      nodes, seconds: (Date.now() - t0) / 1000, vars: M.vars.length, rows: M.rows.length, cutRounds: rounds,
    };
  } finally { model.dispose(); }
}
