// Instance model: JSON documents (examples, CSV uploads) -> the integer arrays the engine takes.
// Pure functions, no DOM: used by the main thread (CSV, map, route table) and by the worker.

export const INT64_MAX = 2n ** 63n - 1n;
const INF = "inf";

const finite = (v) => v !== INF;
const big = (v) => (v === INF ? INT64_MAX : BigInt(Math.round(v)));

// Distance and duration matrices as plain arrays of numbers (INF never occurs in them).
// "euclid" rule: sqrt(dx*dx + dy*dy) on the raw coordinates, then round to the nearest integer
// or (DIMACS) scale by 10 and truncate. Python verifies this against PyVRP's own matrices
// for every bundled example (scripts/export_examples.py).
//
// Open routes (doc.open, the OVRP convention of the literature): the vehicle ends at its last customer, so
// every client -> depot distance and duration is 0 (scripts/export_instance.py open_routes() does the same
// for the Python parity tests).
function openReturn(mat, doc) {
  const n = doc.nd + doc.nc;
  const out = mat.slice();
  for (let i = doc.nd; i < n; i++) for (let j = 0; j < doc.nd; j++) out[i * n + j] = 0;
  return out;
}

export function buildMatrices(doc) {
  const base = buildClosedMatrices(doc, doc.matrices);
  if (!doc.open) return base;
  const dist = openReturn(base.dist, doc);
  return { dist, dur: base.dur === base.dist ? dist : openReturn(base.dur, doc) };
}

// Fewer vehicles first (hierarchical objective of the OVRP literature: fleet size, then distance).
// Every vehicle used costs an extra fixed amount M that is larger than the cost of the solution that serves
// each customer on its own route (the "star" solution, computed from the closed matrices). Under the triangle
// inequality no solution costs more than that, so a solution with fewer vehicles always has the lower total
// cost and, for a given number of vehicles, the original objective decides. Offered only when no vehicle type
// has a fixed cost of its own (with fixed costs the order would only be approximate).
// scripts/export_instance.py fleet_first() computes the same number for the Python parity tests.
export function canFleetFirst(doc) {
  return doc.vehicleTypes.every((v) => v[3] === 0);
}

export function fleetFirstCost(doc) {
  const { nd, nc } = doc;
  const n = nd + nc;
  const { dist, dur } = buildClosedMatrices(doc, doc.matrices);
  let star = 0;
  for (let c = 0; c < nc; c++) {
    let outD = 0, backD = 0, outT = 0, backT = 0;
    for (let d = 0; d < nd; d++) {
      outD = Math.max(outD, dist[d * n + nd + c]);
      backD = Math.max(backD, dist[(nd + c) * n + d]);
      outT = Math.max(outT, dur[d * n + nd + c]);
      backT = Math.max(backT, dur[(nd + c) * n + d]);
    }
    star += Math.max(...doc.vehicleTypes.map((v) => v[8] * (outD + backD) + v[9] * (outT + backT)));
  }
  return star + 1;
}

// M of a document (doc.fleetM caches it, the matrices are large).
const vehicleCost = (doc) => doc.fleetM ?? fleetFirstCost(doc);

// Splits an engine cost of a fleet-first solve into [vehicles, original objective] (the original objective
// is always smaller than M, so the division is exact).
export function splitFleetCost(cost, doc) {
  const m = vehicleCost(doc);
  return [Math.floor(cost / m), cost % m];
}

function buildClosedMatrices(doc, m) {
  const n = doc.nd + doc.nc;
  if (!m.formula) return { dist: m.dist, dur: m.dur };

  const dist = new Array(n * n);
  const round = m.round === "round";
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const dx = doc.x[i] - doc.x[j];
      const dy = doc.y[i] - doc.y[j];
      const d = Math.sqrt(dx * dx + dy * dy);
      dist[i * n + j] = round ? Math.round(d) : Math.trunc(10 * d);
    }
  }
  return { dist, dur: dist };
}

// The arrays of pv_instance_create(), as BigInt (written into an int64 heap view).
export function docToArrays(doc) {
  const { nd, nc, dims } = doc;
  const { dist, dur } = buildMatrices(doc);
  const m = doc.fleetFirst ? vehicleCost(doc) : 0;
  const types = doc.vehicleTypes.map((v) => (m ? [v[0], v[1], v[2], v[3] + m, ...v.slice(4)] : v));
  return {
    nd, nc, dims, nvt: doc.vehicleTypes.length,
    x: doc.x.map(big), y: doc.y.map(big),
    depot: doc.depot.flat().map(big),
    client: doc.client.flat().map(big),
    del: doc.delivery.flat().map(big),
    pick: doc.pickup.flat().map(big),
    vt: types.flat().map(big),
    cap: doc.capacity.flat().map(big),
    dist: dist.map(big), dur: dur.map(big),
  };
}

// Human-readable features of an instance, for the badges.
export function features(doc) {
  const tags = [];
  if (doc.nd > 1) tags.push(`${doc.nd} depots`);
  if (doc.vehicleTypes.length > 1) tags.push(`${doc.vehicleTypes.length} vehicle types`);
  const tw = doc.client.some((c) => c[1] !== 0 || finite(c[2]));
  if (tw) tags.push("time windows");
  if (doc.pickup.some((p) => p.some((v) => v > 0))) tags.push("pickups");
  if (doc.vehicleTypes.some((v) => v[3] !== 0)) tags.push("fixed vehicle costs");
  if (doc.open) tags.push("open routes");
  if (doc.fleetFirst) tags.push("fewer vehicles first");
  return tags;
}

// A CSV table (x, y, demand [, ready, due, service]); the first data row is the depot.
// Header names are recognised when present; otherwise the order above is used.
export function csvToDoc(text, { capacity, vehicles, rounding, name }) {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
  if (lines.length < 3) throw new Error("The table needs a depot row and at least two customers.");
  if (lines.length > 1501) throw new Error("At most 1500 customers are supported in this version.");
  if (!(capacity > 0)) throw new Error("Enter a vehicle capacity greater than 0.");

  const sep = [";", "\t", ","].find((s) => lines[0].includes(s)) ?? ",";
  const rows = lines.map((l) => l.split(sep).map((c) => c.trim()));
  let col = { x: 0, y: 1, demand: 2, ready: 3, due: 4, service: 5 };
  if (rows[0].some((c) => c !== "" && Number.isNaN(Number(c)))) {
    const head = rows.shift().map((c) => c.toLowerCase());
    const find = (...names) => head.findIndex((h) => names.includes(h));
    col = {
      x: find("x", "xcoord", "x_coord", "lon"), y: find("y", "ycoord", "y_coord", "lat"),
      demand: find("demand", "dem", "q"),
      ready: find("ready", "ready_time", "tw_early", "early", "start"),
      due: find("due", "due_date", "tw_late", "late", "end"),
      service: find("service", "service_time", "service_duration"),
    };
    if (col.x < 0 || col.y < 0 || col.demand < 0)
      throw new Error("The header must contain x, y and demand columns.");
  }

  const scale = rounding === "dimacs" ? 10 : 1;
  const num = (r, k, line) => {
    const v = Number(r[k]);
    if (r[k] === undefined || r[k] === "" || Number.isNaN(v)) throw new Error(`Row ${line}: column ${k + 1} is not a number.`);
    return v;
  };
  const opt = (r, k, dflt) => (k >= 0 && r[k] !== undefined && r[k] !== "" ? Number(r[k]) : dflt);
  const t = (v) => (v === INF ? INF : Math.trunc(v * scale));

  const x = [], y = [], client = [], delivery = [];
  let depot = null;
  rows.forEach((r, i) => {
    const line = i + 1;
    x.push(num(r, col.x, line));
    y.push(num(r, col.y, line));
    const demand = Math.round(num(r, col.demand, line));
    const ready = opt(r, col.ready, 0);
    const due = opt(r, col.due, INF);
    const service = opt(r, col.service, 0);
    if (due !== INF && (Number.isNaN(due) || Number.isNaN(ready) || Number.isNaN(service)))
      throw new Error(`Row ${line}: time columns must be numbers.`);
    if (i === 0) {
      depot = [t(ready), due === INF || Number.isNaN(due) ? INF : t(due), 0];
    } else {
      if (demand < 0) throw new Error(`Row ${line}: demand must not be negative.`);
      if (demand > capacity) throw new Error(`Row ${line}: demand ${demand} exceeds the vehicle capacity ${capacity}.`);
      client.push([t(Number.isNaN(service) ? 0 : service), t(Number.isNaN(ready) ? 0 : ready), due === INF || Number.isNaN(due) ? INF : t(due)]);
      delivery.push([demand]);
    }
  });

  const nc = client.length;
  const fleet = Math.max(1, Math.min(Math.round(vehicles) || nc, nc));
  return {
    id: "custom", name: name || "Your table", variant: "", reference: "", doi: "", scale, rounding,
    bks: null, nd: 1, nc, dims: 1, x, y,
    depot: [depot], client, delivery, pickup: delivery.map(() => [0]),
    vehicleTypes: [[fleet, 0, 0, 0, depot[0], depot[1], INF, INF, 1, 0]],
    capacity: [[Math.round(capacity)]],
    matrices: { formula: "euclid", round: rounding === "dimacs" ? "dimacs" : "round" },
  };
}

// Route distance in the doc's units (before dividing by the scale), for the route table.
export function routeStats(doc, route, matrices) {
  const n = doc.nd + doc.nc;
  const vt = doc.vehicleTypes[route.vehicleType];
  const stops = [vt[1], ...route.visits.map((c) => doc.nd + c), vt[2]];
  let dist = 0;
  for (let k = 0; k + 1 < stops.length; k++) dist += matrices.dist[stops[k] * n + stops[k + 1]];
  const load = route.visits.reduce((s, c) => s + doc.delivery[c][0], 0);
  const pickup = route.visits.reduce((s, c) => s + doc.pickup[c][0], 0);
  return { dist, load, pickup, capacity: doc.capacity[route.vehicleType][0] };
}
