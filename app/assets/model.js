// Instance model: JSON documents (examples, CSV uploads) -> the integer arrays the engine takes.
// Pure functions, no DOM: used by the main thread (CSV, map, route table) and by the worker.

export const INT64_MAX = 2n ** 63n - 1n;
const INF = "inf";

const finite = (v) => v !== INF;

// Locations: depots, then the clients, then the two locations of every pickup-and-delivery request (shipment):
// pickup of request s at nd + nc + 2 s, its delivery one further. A route visit v is at location nd + v: v < nc is
// client v, otherwise request s = (v - nc) >> 1, pickup when (v - nc) is even, delivery when odd.
export const numShipments = (doc) => doc.ns || 0;
export const numLocations = (doc) => doc.nd + doc.nc + 2 * numShipments(doc);

// Label of a route visit: the customer number, or P3 / D3 for the pickup / delivery of request 3.
export function visitLabel(doc, v) {
  if (v < doc.nc) return String(v + 1);
  const k = v - doc.nc;
  return (k % 2 ? "D" : "P") + ((k >> 1) + 1);
}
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
  const n = numLocations(doc);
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
  return doc.vehicleTypes.every((v) => v[3] === 0) && !hasBackhaulRule(doc) && !hasPrizes(doc);
}

// Why "fewer vehicles first" is not offered, for the note under the box ("" when it is offered).
export function fleetFirstBlocker(doc) {
  if (hasBackhaulRule(doc)) return "Not offered for this instance: the rule that deliveries come before pickups is built from very large distances, which would make the extra cost per vehicle too large for the search.";
  if (hasPrizes(doc)) return "Not offered for this instance: its customers are optional, so the objective also contains the prizes of the customers that are not visited, and the extra cost per vehicle could no longer be told apart from them.";
  if (!doc.vehicleTypes.every((v) => v[3] === 0)) return "Not offered for this instance: its vehicles have fixed costs, which already weigh the fleet size against the distance.";
  return "";
}

// A hard limit on the number of vehicles. It is the vehicle count of PyVRP's vehicle type, with no extra cost per
// vehicle, so the search has to serve every customer with at most k vehicles (a different, usually harder problem
// than the instance's own fleet). With several vehicle types a single number would not say which type is limited,
// so the limit is offered for one vehicle type only.
export function canLimitFleet(doc) {
  return doc.vehicleTypes.length === 1;
}

export function limitFleetBlocker(doc) {
  return canLimitFleet(doc) ? "" : "Not offered for this instance: it has several vehicle types, and one number would not say which of them is limited.";
}

// The same instance with at most k vehicles (never more than the instance already allows).
export function limitFleet(doc, k) {
  const kk = Math.max(1, Math.floor(k));
  return { ...doc, maxVehicles: kk, vehicleTypes: doc.vehicleTypes.map((v) => [Math.min(v[0], kk), ...v.slice(1)]) };
}

// Fewest vehicles that the load alone needs: per load dimension the total delivery, and the total pickup, over the
// capacity, rounded up. 0 when this cannot be said (pickup and delivery requests, an unlimited capacity).
export function minVehicles(doc) {
  if (numShipments(doc) || !canLimitFleet(doc) || hasPrizes(doc)) return 0; // optional customers: no load bound
  let lb = 1;
  for (let d = 0; d < doc.dims; d++) {
    const cap = doc.capacity[0][d];
    if (!(Number.isFinite(cap) && cap > 0)) continue;
    const del = doc.delivery.reduce((a, q) => a + q[d], 0);
    const pick = doc.pickup.reduce((a, q) => a + q[d], 0);
    lb = Math.max(lb, Math.ceil(Math.max(del, pick) / cap));
  }
  return lb;
}

export function fleetFirstCost(doc) {
  const { nd } = doc;
  const n = numLocations(doc);
  const { dist, dur } = buildClosedMatrices(doc, doc.matrices);
  let star = 0;
  for (let c = 0; c < n - nd; c++) { // every client and every pickup and delivery location, as if visited alone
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

// Backhauls (VRPB): a route serves its linehaul customers (delivery > 0) before its backhaul customers
// (pickup > 0). PyVRP states this in the matrices (pyvrp/read.py, _distance_matrices): the distance from a depot to a
// backhaul customer and from a backhaul customer to a linehaul customer is BACKHAUL_BLOCK, so any route that breaks the
// order costs far more than any other. m.backhaul switches it on; scripts/export_examples.py checks it against PyVRP.
export const BACKHAUL_BLOCK = 2 ** 44; // pyvrp.constants.MAX_VALUE

export function hasBackhaulRule(doc) {
  return Boolean(doc.matrices && doc.matrices.backhaul);
}

// Optional customers with prizes (PCVRPTW; PyVRP: a client with a prize is optional, one without is required). The
// solution cost is the distance plus the prizes of the customers that are not visited, so a prize is the price of
// leaving a customer out. doc.prize[c] is in the units of the distances (already multiplied by the scale).
export function hasPrizes(doc) {
  return Boolean(doc) && Array.isArray(doc.prize) && doc.prize.some((p) => p > 0);
}

// The numbers (1-based, as in the route table) of the customers that no route visits.
export function notVisited(doc, routes) {
  const seen = new Set();
  for (const r of routes) for (const c of r.visits) seen.add(c);
  const out = [];
  for (let c = 0; c < doc.nc; c++) if (!seen.has(c)) out.push(c + 1);
  return out;
}

// The customers that no route visits, and the sum of their prizes (what the objective pays for leaving them out).
export function uncollected(doc, routes) {
  const seen = new Set();
  for (const r of routes) for (const c of r.visits) seen.add(c);
  let count = 0, prize = 0;
  for (let c = 0; c < doc.nc; c++) {
    if (seen.has(c)) continue;
    count++;
    prize += doc.prize ? doc.prize[c] : 0;
  }
  return { count, prize };
}

function applyBackhaulRule(dist, doc) {
  const { nd, nc } = doc;
  const n = numLocations(doc);
  const isBack = (c) => doc.pickup[c][0] > 0;
  const isLine = (c) => doc.delivery[c][0] > 0;
  for (let c = 0; c < nc; c++) {
    if (!isBack(c)) continue;
    for (let d = 0; d < nd; d++) dist[d * n + nd + c] = BACKHAUL_BLOCK;
    for (let l = 0; l < nc; l++) if (isLine(l)) dist[(nd + c) * n + nd + l] = BACKHAUL_BLOCK;
  }
}

// Rounding rules of the "euclid" formula: round to an integer, DIMACS (x10, truncated) or exact (x1000, rounded,
// the convention of PyVRP's pickup-and-delivery instances).
const ROUNDING = {
  round: (d) => Math.round(d),
  dimacs: (d) => Math.trunc(10 * d),
  exact: (d) => Math.round(1000 * d),
};

function buildClosedMatrices(doc, m) {
  const n = numLocations(doc);
  if (!m.formula) return { dist: m.dist, dur: m.dur };

  const dist = new Array(n * n);
  const rounding = ROUNDING[m.round] ?? ROUNDING.dimacs;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const dx = doc.x[i] - doc.x[j];
      const dy = doc.y[i] - doc.y[j];
      dist[i * n + j] = rounding(Math.sqrt(dx * dx + dy * dy));
    }
  }
  if (m.backhaul) applyBackhaulRule(dist, doc);
  return { dist, dur: dist };
}

// The arrays of pv_instance_create(), as BigInt (written into an int64 heap view).
export function docToArrays(doc) {
  const { nd, nc, dims } = doc;
  const { dist, dur } = buildMatrices(doc);
  const m = doc.fleetFirst ? vehicleCost(doc) : 0;
  const types = doc.vehicleTypes.map((v) => (m ? [v[0], v[1], v[2], v[3] + m, ...v.slice(4)] : v));
  return {
    nd, nc, dims, nvt: doc.vehicleTypes.length, ns: numShipments(doc), nl: numLocations(doc),
    x: doc.x.map(big), y: doc.y.map(big),
    // per request: pickup location, delivery location, pickup tw early / late / service, delivery tw early / late /
    // service, amount
    ship: (doc.shipments || []).flatMap((r, k) => [doc.nd + doc.nc + 2 * k, doc.nd + doc.nc + 2 * k + 1, ...r].map(big)),
    depot: doc.depot.flat().map(big),
    client: doc.client.flat().map(big),
    del: doc.delivery.flat().map(big),
    pick: doc.pickup.flat().map(big),
    vt: types.flat().map(big),
    cap: doc.capacity.flat().map(big),
    dist: dist.map(big), dur: dur.map(big),
    // per customer: prize, required (0 for a customer with a prize); empty when no customer is optional
    extra: hasPrizes(doc) ? doc.prize.flatMap((p) => [p, p > 0 ? 0 : 1]).map(big) : [],
  };
}

// Human-readable features of an instance, for the badges.
export function features(doc) {
  const tags = [];
  if (numShipments(doc)) tags.push("pickup and delivery pairs");
  if (doc.nd > 1) tags.push(`${doc.nd} depots`);
  if (doc.vehicleTypes.length > 1) tags.push(`${doc.vehicleTypes.length} vehicle types`);
  const tw = doc.client.some((c) => c[1] !== 0 || finite(c[2]))
    || (doc.shipments || []).some((r) => r[0] !== 0 || finite(r[1]) || r[3] !== 0 || finite(r[4]));
  if (tw) tags.push("time windows");
  if (hasBackhaulRule(doc)) tags.push("deliveries before pickups");
  else if (doc.pickup.some((p, i) => p.some((v) => v > 0) && doc.delivery[i].some((v) => v > 0))) tags.push("simultaneous pickup and delivery");
  else if (doc.pickup.some((p) => p.some((v) => v > 0))) tags.push("pickups");
  if (hasPrizes(doc)) tags.push("optional customers with prizes");
  if (doc.vehicleTypes.some((v) => v[3] !== 0)) tags.push("fixed vehicle costs");
  if (doc.open) tags.push("open routes");
  if (doc.fleetFirst) tags.push("fewer vehicles first");
  if (doc.maxVehicles) tags.push(`at most ${doc.maxVehicles} vehicles`);
  return tags;
}

// A CSV table (x, y, demand [, ready, due, service]); the first data row is the depot.
// Header names are recognised when present; otherwise the order above is used.
export function csvToDoc(text, { capacity, vehicles, rounding, name, backhaulFirst = true }) {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
  if (lines.length < 3) throw new Error("The table needs a depot row and at least two customers.");
  if (lines.length > 1501) throw new Error("At most 1500 customers are supported in this version.");
  if (!(capacity > 0)) throw new Error("Enter a vehicle capacity greater than 0.");

  const sep = [";", "\t", ","].find((s) => lines[0].includes(s)) ?? ",";
  const rows = lines.map((l) => l.split(sep).map((c) => c.trim()));
  let col = { x: 0, y: 1, demand: 2, ready: 3, due: 4, service: 5, backhaul: -1, prize: -1 };
  if (rows[0].some((c) => c !== "" && Number.isNaN(Number(c)))) {
    const head = rows.shift().map((c) => c.toLowerCase());
    const find = (...names) => head.findIndex((h) => names.includes(h));
    col = {
      x: find("x", "xcoord", "x_coord", "lon"), y: find("y", "ycoord", "y_coord", "lat"),
      demand: find("demand", "dem", "q"),
      ready: find("ready", "ready_time", "tw_early", "early", "start"),
      due: find("due", "due_date", "tw_late", "late", "end"),
      service: find("service", "service_time", "service_duration"),
      backhaul: find("backhaul", "pickup", "pick_up"),
      prize: find("prize", "prizes", "profit", "reward"),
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

  const x = [], y = [], client = [], delivery = [], pickup = [], prize = [];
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
      const back = Math.round(opt(r, col.backhaul, 0));
      if (Number.isNaN(back) || back < 0) throw new Error(`Row ${line}: the backhaul quantity must be a number that is not negative.`);
      if (back > capacity) throw new Error(`Row ${line}: backhaul quantity ${back} exceeds the vehicle capacity ${capacity}.`);
      pickup.push([back]);
      const pz = opt(r, col.prize, 0);
      if (Number.isNaN(pz) || pz < 0) throw new Error(`Row ${line}: the prize must be a number that is not negative.`);
      prize.push(t(pz));
    }
  });

  const nc = client.length;
  const anyBack = pickup.some((p) => p[0] > 0);
  const mixed = pickup.some((p, i) => p[0] > 0 && delivery[i][0] > 0);
  // Backhauls: a customer either receives goods (demand) or sends goods (backhaul). Deliveries before pickups is a rule
  // of the VRPB; a customer with both is a simultaneous pickup and delivery, which has no such order.
  const rule = anyBack && backhaulFirst;
  if (rule && mixed)
    throw new Error("With deliveries before pickups, a customer must have either a demand or a backhaul quantity, not both. Untick the rule to allow both.");
  const fleet = Math.max(1, Math.min(Math.round(vehicles) || nc, nc));
  return {
    id: "custom", name: name || "Your table", variant: "", reference: "", doi: "", scale, rounding,
    bks: null, nd: 1, nc, dims: 1, x, y,
    depot: [depot], client, delivery, pickup,
    ...(prize.some((p) => p > 0) ? { prize } : {}),
    vehicleTypes: [[fleet, 0, 0, 0, depot[0], depot[1], INF, INF, 1, 0]],
    capacity: [[Math.round(capacity)]],
    matrices: { formula: "euclid", round: rounding === "dimacs" ? "dimacs" : "round", ...(rule ? { backhaul: true } : {}) },
  };
}

// Route distance in the doc's units (before dividing by the scale), for the route table.
export function routeStats(doc, route, matrices) {
  const n = numLocations(doc);
  const vt = doc.vehicleTypes[route.vehicleType];
  const stops = [vt[1], ...route.visits.map((c) => doc.nd + c), vt[2]];
  let dist = 0;
  for (let k = 0; k + 1 < stops.length; k++) dist += matrices.dist[stops[k] * n + stops[k + 1]];
  const pickup = route.visits.reduce((s, c) => s + (c < doc.nc ? doc.pickup[c][0] : 0), 0);
  // Load: the goods on board, at most. The vehicle leaves with all deliveries of its customers; a customer takes
  // delivery out and brings pickup in; a request is on board between its pickup and its delivery.
  let onboard = route.visits.reduce((s, c) => s + (c < doc.nc ? doc.delivery[c][0] : 0), 0);
  let load = onboard;
  for (const c of route.visits) {
    if (c < doc.nc) onboard += doc.pickup[c][0] - doc.delivery[c][0];
    else {
      const amount = doc.shipments[(c - doc.nc) >> 1][6];
      onboard += (c - doc.nc) % 2 ? -amount : amount;
    }
    load = Math.max(load, onboard);
  }
  return { dist, load, pickup, capacity: doc.capacity[route.vehicleType][0] };
}
