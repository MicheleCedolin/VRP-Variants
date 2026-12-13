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

// Location of a route visit: a customer or request stop v >= 0 is at nd + v; a visit to depot d in the middle of a
// route (the vehicle returns to reload) is written -1 - d and is at the location of the depot.
export const visitLocation = (doc, v) => (v < 0 ? -1 - v : doc.nd + v);

// Label of a route visit: the customer number, P3 / D3 for the pickup / delivery of request 3, or "depot" for a
// return to the depot to reload.
export function visitLabel(doc, v) {
  if (v < 0) return doc.nd > 1 ? `depot ${-v}` : "depot";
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

// Site-dependent vehicles (several routing profiles): doc.allowed[p] = the customers (0-based) that vehicles of
// profile p may serve, or null when they may serve all; doc.vehicleProfile[t] = the profile of vehicle type t.
// PyVRP makes the distance and the duration to and from every other customer MAX_VALUE (2^44) for that profile.
// Here the value is 2^33: with 2^44 the sums of distance and penalty reach the limit of a 64-bit integer and the
// cost overflows (found with -fsanitize=signed-integer-overflow), which made the first local search of medium
// instances take minutes; 2^33 is still hundreds of times the cost of any solution of the bundled instances
// (scripts/export_instance.py PROFILE_BLOCK has the same value for the Python parity tests).
export const PROFILE_BLOCK = 2 ** 33;

export function hasProfiles(doc) {
  return Boolean(doc) && Array.isArray(doc.allowed) && doc.allowed.length > 0;
}

export function numProfiles(doc) {
  return hasProfiles(doc) ? doc.allowed.length : 1;
}

export function vehicleProfile(doc, t) {
  return doc.vehicleProfile ? doc.vehicleProfile[t] : 0;
}

function blockClients(mat, doc, allowed) {
  if (!allowed) return mat;
  const n = numLocations(doc);
  const ok = new Set(allowed);
  const out = mat.slice();
  for (let c = 0; c < doc.nc; c++) {
    if (ok.has(c)) continue;
    const k = doc.nd + c;
    for (let j = 0; j < n; j++) { out[k * n + j] = PROFILE_BLOCK; out[j * n + k] = PROFILE_BLOCK; }
  }
  for (let i = 0; i < n; i++) out[i * n + i] = 0;
  return out;
}

// The matrices of the engine: {dist, dur} of profile 0 and, in profiles, those of every profile (one entry
// {dist, dur} per profile; a single one when the vehicles are not site dependent).
export function buildMatrices(doc) {
  const closed = buildClosedMatrices(doc, doc.matrices);
  const same = closed.dur === closed.dist;
  const lists = hasProfiles(doc) ? doc.allowed : [null];
  const profiles = lists.map((allowed) => {
    let dist = blockClients(closed.dist, doc, allowed);
    let dur = same ? dist : blockClients(closed.dur, doc, allowed);
    if (doc.open) {
      dist = openReturn(dist, doc);
      dur = same ? dist : openReturn(dur, doc);
    }
    return { dist, dur };
  });
  return { ...profiles[0], profiles };
}

// Fewer vehicles first (hierarchical objective of the OVRP literature: fleet size, then distance).
// Every vehicle used costs an extra fixed amount M that is larger than the cost of the solution that serves
// each customer on its own route (the "star" solution, computed from the closed matrices). Under the triangle
// inequality no solution costs more than that, so a solution with fewer vehicles always has the lower total
// cost and, for a given number of vehicles, the original objective decides. Offered only when no vehicle type
// has a fixed cost of its own (with fixed costs the order would only be approximate).
// scripts/export_instance.py fleet_first() computes the same number for the Python parity tests.
export function canFleetFirst(doc) {
  return !hasLatency(doc) && doc.vehicleTypes.every((v) => v[3] === 0) && !hasBackhaulRule(doc) && !hasPrizes(doc) && !hasReloads(doc) && !hasProfiles(doc) && !hasGroups(doc);
}

// Why "fewer vehicles first" is not offered, for the note under the box ("" when it is offered).
export function fleetFirstBlocker(doc) {
  if (hasLatency(doc)) return "Not offered for the latency problem: the fleet size is part of the instance there, because every extra vehicle lowers the sum of the arrival times.";
  if (hasBackhaulRule(doc)) return "Not offered for this instance: the rule that deliveries come before pickups is built from very large distances, which would make the extra cost per vehicle too large for the search.";
  if (hasPrizes(doc)) return "Not offered for this instance: its customers are optional, so the objective also contains the prizes of the customers that are not visited, and the extra cost per vehicle could no longer be told apart from them.";
  if (hasGroups(doc)) return "Not offered for this instance: only one customer of every group is visited, and the extra cost per vehicle (larger than the cost of serving every customer on a route of its own) has not been checked for that case.";
  if (hasReloads(doc)) return "Not offered for this instance: its vehicles make several trips, and the extra cost per vehicle (larger than the cost of serving every customer on a route of its own) has not been checked for that case.";
  if (hasProfiles(doc)) return "Not offered for this instance: its vehicle types may serve only some of the customers, and the extra cost per vehicle (larger than the cost of serving every customer on a route of its own) has not been checked for that case.";
  if (!doc.vehicleTypes.every((v) => v[3] === 0)) return "Not offered for this instance: its vehicles have fixed costs, which already weigh the fleet size against the distance.";
  return "";
}

// Open routes: a vehicle that makes several trips would return to the depot to reload at no cost, because every
// distance back to the depot is 0 then, so the option is not offered for such instances.
export function canOpen(doc) {
  return !hasReloads(doc) && !hasLatency(doc);
}

export function openBlocker(doc) {
  if (hasLatency(doc)) return "Routes are always open in the latency problem: a vehicle stops at its last customer, and the way back does not count.";
  return canOpen(doc) ? "" : "Not offered for this instance: its vehicles make several trips, and with open routes every return to the depot, also to reload, would cost nothing.";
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
  // optional customers, customer groups or several trips per vehicle: the load gives no bound
  if (numShipments(doc) || !canLimitFleet(doc) || hasPrizes(doc) || hasReloads(doc) || hasGroups(doc)) return 0;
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

// Release times: the goods of a customer are only available at the depot from its release time on, so a trip that
// serves the customer cannot leave the depot earlier. doc.release[c] is in the units of the times (times the scale).
export function hasRelease(doc) {
  return Boolean(doc) && Array.isArray(doc.release) && doc.release.some((r) => r > 0);
}

// Several trips per vehicle: doc.vehicleReload[t] = [maximum number of reloads ("inf": unlimited), [depots to which
// vehicles of type t may return in the middle of a route]], one entry per vehicle type. On such a return the vehicle
// unloads its pickups and loads the deliveries of its next trip, so the capacity holds per trip.
export function hasReloads(doc) {
  return Boolean(doc) && Array.isArray(doc.vehicleReload) && doc.vehicleReload.some((r) => r[1].length > 0);
}

// Optional customers with prizes (PCVRPTW; PyVRP: a client with a prize is optional, one without is required). The
// solution cost is the distance plus the prizes of the customers that are not visited, so a prize is the price of
// leaving a customer out. doc.prize[c] is in the units of the distances (already multiplied by the scale).
export function hasPrizes(doc) {
  return Boolean(doc) && Array.isArray(doc.prize) && doc.prize.some((p) => p > 0);
}

// Client groups (GVRP; PyVRP: mutually exclusive groups, as read from MUTUALLY_EXCLUSIVE_GROUP_SECTION): doc.groups =
// one list of customers (0-based) per group, in the order of PyVRP's groups; exactly one customer of every group is
// visited, and a customer that is in no group is always visited (unless it has a prize).
export function hasGroups(doc) {
  return Boolean(doc) && Array.isArray(doc.groups) && doc.groups.length > 0;
}

// The group of every customer (-1: none) and its position in the group (the order of the group matters for the
// search when alternatives tie).
export function groupIndex(doc) {
  const group = new Array(doc.nc).fill(-1), position = new Array(doc.nc).fill(0);
  (doc.groups || []).forEach((members, g) => members.forEach((c, k) => { group[c] = g; position[c] = k; }));
  return { group, position };
}

// How the groups are served: the number of groups, the groups that exactly one of the routes' customers belongs to
// (all of them in a feasible solution), and the customers visited.
export function groupsServed(doc, routes) {
  const { group } = groupIndex(doc);
  const per = new Array((doc.groups || []).length).fill(0);
  let visited = 0;
  for (const r of routes) for (const c of r.visits) if (c >= 0 && c < doc.nc) { visited++; if (group[c] >= 0) per[group[c]]++; }
  return { groups: per.length, served: per.filter((k) => k === 1).length, visited };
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
  const { profiles } = buildMatrices(doc);
  const grp = groupIndex(doc);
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
    // the matrices of every routing profile, one after the other (all distance matrices, then all duration matrices)
    dist: profiles.flatMap((m) => m.dist).map(big), dur: profiles.flatMap((m) => m.dur).map(big),
    // per customer: prize, required (0 for a customer with a prize or in a group), release time, group (-1: none) and
    // position in the group; empty when none of them is used
    extra: hasPrizes(doc) || hasRelease(doc) || hasGroups(doc)
      ? Array.from({ length: nc }, (_, c) => {
        const p = doc.prize ? doc.prize[c] : 0;
        return [p, p > 0 || grp.group[c] >= 0 ? 0 : 1, doc.release ? doc.release[c] : 0, grp.group[c], grp.position[c]];
      }).flat().map(big)
      : [],
    // per vehicle type: maximum number of reloads, the reload depots as a bit mask, the routing profile; empty when
    // no vehicle reloads and the vehicles are not site dependent
    vx: hasReloads(doc) || hasProfiles(doc)
      ? doc.vehicleTypes.flatMap((_, t) => {
        const [max, depots] = doc.vehicleReload ? doc.vehicleReload[t] : ["inf", []];
        return [big(max), depots.reduce((m, d) => m | (1n << BigInt(d)), 0n), BigInt(vehicleProfile(doc, t))];
      })
      : [],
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
  if (hasGroups(doc)) tags.push("one customer per group");
  if (hasRelease(doc)) tags.push("release times");
  if (hasReloads(doc)) tags.push("several trips per vehicle");
  if (hasProfiles(doc)) tags.push("site-dependent vehicles");
  if (doc.vehicleTypes.some((v) => v[3] !== 0)) tags.push("fixed vehicle costs");
  if (hasLatency(doc)) tags.push("latency: sum of arrival times");
  if (doc.open && !hasLatency(doc)) tags.push("open routes");
  if (doc.fleetFirst) tags.push("fewer vehicles first");
  if (doc.maxVehicles) tags.push(`at most ${doc.maxVehicles} vehicles`);
  return tags;
}

// A CSV table (x, y, demand [, ready, due, service]); the first data row is the depot.
// Header names are recognised when present; otherwise the order above is used.
export function csvToDoc(text, { capacity, vehicles, rounding, name, backhaulFirst = true, reload = false, latency = false }) {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
  if (lines.length < 3) throw new Error("The table needs a depot row and at least two customers.");
  if (lines.length > 1501) throw new Error("At most 1500 customers are supported in this version.");
  if (!(capacity > 0)) throw new Error("Enter a vehicle capacity greater than 0.");

  const sep = [";", "\t", ","].find((s) => lines[0].includes(s)) ?? ",";
  const rows = lines.map((l) => l.split(sep).map((c) => c.trim()));
  let col = { x: 0, y: 1, demand: 2, ready: 3, due: 4, service: 5, backhaul: -1, prize: -1, release: -1, group: -1 };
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
      release: find("release", "release_time", "release_date"),
      group: find("group", "cluster", "group_id"),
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

  const x = [], y = [], client = [], delivery = [], pickup = [], prize = [], release = [], groupOf = [];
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
      const rl = opt(r, col.release, 0);
      if (Number.isNaN(rl) || rl < 0) throw new Error(`Row ${line}: the release time must be a number that is not negative.`);
      release.push(t(rl));
      groupOf.push(col.group >= 0 && r[col.group] !== undefined ? r[col.group] : "");
    }
  });

  // Customer groups: customers with the same (non-empty) group value are one group, in the order of the rows; exactly one
  // of them is visited. A group of a single customer is no choice, so that customer is simply required (as in PyVRP's reader).
  const byId = new Map();
  groupOf.forEach((g, c) => { if (g !== "") byId.set(g, [...(byId.get(g) || []), c]); });
  const groups = [...byId.values()].filter((m) => m.length > 1);
  groups.forEach((m) => m.forEach((c) => {
    if (prize[c] > 0) throw new Error(`Row ${c + 2}: a customer in a group cannot have a prize (exactly one customer of every group is visited).`);
  }));

  const nc = client.length;
  const anyBack = pickup.some((p) => p[0] > 0);
  const mixed = pickup.some((p, i) => p[0] > 0 && delivery[i][0] > 0);
  // Backhauls: a customer either receives goods (demand) or sends goods (backhaul). Deliveries before pickups is a rule
  // of the VRPB; a customer with both is a simultaneous pickup and delivery, which has no such order.
  const rule = anyBack && backhaulFirst;
  if (rule && mixed)
    throw new Error("With deliveries before pickups, a customer must have either a demand or a backhaul quantity, not both. Untick the rule to allow both.");
  const fleet = Math.max(1, Math.min(Math.round(vehicles) || nc, nc));
  if (latency) {
    // the latency problem of the literature (CCVRP): capacity, a fixed fleet and nothing else (see latencyInstText)
    if (!(Math.round(vehicles) >= 1)) throw new Error("The latency problem needs a fleet size: enter the number of vehicles. Without a limit every customer would get a vehicle of its own, because more vehicles always lower the sum of the arrival times.");
    if (client.some((c) => c[0] !== 0 || c[1] !== 0 || c[2] !== INF) || depot[1] !== INF || depot[0] !== 0)
      throw new Error("The latency problem has no time windows or service times: remove the ready, due and service columns, or untick the latency box.");
    if (anyBack || prize.some((p) => p > 0) || release.some((r) => r > 0) || groups.length || reload)
      throw new Error("The latency problem has no backhauls, prizes, release times, customer groups or reloading: remove those columns or options, or untick the latency box.");
    return {
      id: "custom", name: name || "Your table", variant: "Latency (CCVRP)", reference: "", doi: "", scale: 1000, rounding: "exact",
      bks: null, latency: true, open: true, nd: 1, nc, dims: 1, x, y,
      depot: [[0, INF, 0]], client: client.map(() => [0, 0, INF]), delivery, pickup: pickup.map(() => [0]),
      vehicleTypes: [[fleet, 0, 0, 0, 0, INF, INF, INF, 1, 0]],
      capacity: [[Math.round(capacity)]],
      matrices: { formula: "euclid", round: "exact" },
    };
  }
  return {
    id: "custom", name: name || "Your table", variant: "", reference: "", doi: "", scale, rounding,
    bks: null, nd: 1, nc, dims: 1, x, y,
    depot: [depot], client, delivery, pickup,
    ...(prize.some((p) => p > 0) ? { prize } : {}),
    ...(release.some((r) => r > 0) ? { release } : {}),
    ...(groups.length ? { groups } : {}),
    vehicleTypes: [[fleet, 0, 0, 0, depot[0], depot[1], INF, INF, 1, 0]],
    capacity: [[Math.round(capacity)]],
    ...(reload ? { vehicleReload: [[INF, [0]]] } : {}),
    matrices: { formula: "euclid", round: rounding === "dimacs" ? "dimacs" : "round", ...(rule ? { backhaul: true } : {}) },
  };
}

// Route distance in the doc's units (before dividing by the scale), for the route table.
export function routeStats(doc, route, matrices) {
  const n = numLocations(doc);
  const vt = doc.vehicleTypes[route.vehicleType];
  const stops = [vt[1], ...route.visits.map((v) => visitLocation(doc, v)), vt[2]];
  const mat = matrices.profiles ? matrices.profiles[vehicleProfile(doc, route.vehicleType)] : matrices;
  let dist = 0;
  for (let k = 0; k + 1 < stops.length; k++) dist += mat.dist[stops[k] * n + stops[k + 1]];
  const pickup = route.visits.reduce((s, c) => s + (c >= 0 && c < doc.nc ? doc.pickup[c][0] : 0), 0);
  // Load: the goods on board, at most. The vehicle leaves with all deliveries of its customers; a customer takes
  // delivery out and brings pickup in; a request is on board between its pickup and its delivery. A return to the
  // depot to reload starts a new trip, so the load is the largest over the trips (the capacity holds per trip).
  let load = 0;
  const trips = [[]];
  for (const c of route.visits) (c < 0 ? trips.push([]) : trips[trips.length - 1].push(c));
  for (const trip of trips) {
    let onboard = trip.reduce((s, c) => s + (c < doc.nc ? doc.delivery[c][0] : 0), 0);
    load = Math.max(load, onboard);
    for (const c of trip) {
      if (c < doc.nc) onboard += doc.pickup[c][0] - doc.delivery[c][0];
      else {
        const amount = doc.shipments[(c - doc.nc) >> 1][6];
        onboard += (c - doc.nc) % 2 ? -amount : amount;
      }
      load = Math.max(load, onboard);
    }
  }
  return { dist, load, pickup, capacity: doc.capacity[route.vehicleType][0], trips: trips.length };
}

// ---- latency: the sum of the arrival times at the customers (CCVRP, minimum latency problem with capacity) ----
// A vehicle leaves the depot at time 0, drives at speed 1 (the time is the real Euclidean distance) and never waits; the
// way back does not count, so routes are open. At most vehicleTypes[0][0] routes, capacity capacity[0][0] each. The search
// is the GRASP + RVND solver of the LLRP repository (wasm/latency), which reads the instance as text.
export const hasLatency = (doc) => Boolean(doc) && doc.latency === true;

// The engine's flags: the configuration found by irace for the LLRP study (configuration 267, cpp/irace/best.flags of
// https://github.com/MicheleCedolin/Latency-Location-Routing-Problem). scripts/latency_tools.py has the same string.
export const LATENCY_FLAGS = "--ops relocate,oropt2,swap11,swap21,2optstar,swapstar,dexch,rdepot,ds --so --rcl 8 --it-div 9 --it-int 5 "
  + "--select first --order random --so-win-up 6 --so-win-down 4 --so-f1 1.5636 --so-f2 2.068 --beta0-scale 1.1026 --ils 10";

// Shortest text of a number: the same as scripts/latency_tools.py num().
const num = (v) => String(v);

// The instance text of the engine (wasm/latency/llrp_fast.cpp): one depot, at most K routes.
export function latencyInstText(doc) {
  const dep = `${num(doc.x[0])} ${num(doc.y[0])}`;
  const rows = [];
  for (let c = 0; c < doc.nc; c++) rows.push(`${num(doc.x[doc.nd + c])} ${num(doc.y[doc.nd + c])} ${num(doc.delivery[c][0])}`);
  const bks = doc.bks ? doc.bks / doc.scale : 0;
  return ["LLRP_INSTANCE 1", `name ${String(doc.id || "instance").replace(/\s+/g, "_")}`, `n ${doc.nc}`, "m 1", `Q ${num(doc.capacity[0][0])}`,
    `Nv ${doc.vehicleTypes[0][0]}`, "Ng 1", `bks ${num(bks)}`, "depots", dep, "customers", ...rows].join("\n") + "\n";
}

// Arrival times and latency of routes (visits are customer numbers 0..nc-1), computed from the coordinates with the same
// IEEE operations as the engine; independent of the engine's own bookkeeping. Distances are not rounded.
export function latencyOfRoutes(doc, routes) {
  let total = 0;
  const per = routes.map((r) => {
    let px = doc.x[0], py = doc.y[0], t = 0, latency = 0;
    const arrivals = [];
    for (const c of r.visits) {
      const x = doc.x[doc.nd + c], y = doc.y[doc.nd + c];
      const dx = px - x, dy = py - y;
      t += Math.sqrt(dx * dx + dy * dy);
      arrivals.push(t);
      latency += t;
      px = x; py = y;
    }
    total += latency;
    return { latency, end: t, arrivals };
  });
  return { total, routes: per };
}

// Is a set of routes a solution of the latency problem? Returns the problems found ([] when it is one): every customer
// once, the load of a route within the capacity, at most K routes.
export function latencyProblems(doc, routes) {
  const out = [];
  const seen = new Array(doc.nc).fill(0);
  const cap = doc.capacity[0][0];
  if (routes.length > doc.vehicleTypes[0][0]) out.push(`${routes.length} routes, more than the ${doc.vehicleTypes[0][0]} vehicles`);
  routes.forEach((r, k) => {
    let load = 0;
    for (const c of r.visits) { seen[c]++; load += doc.delivery[c][0]; }
    if (load > cap) out.push(`route ${k + 1} carries ${load}, more than the capacity ${cap}`);
  });
  const missing = seen.filter((v) => v === 0).length, twice = seen.filter((v) => v > 1).length;
  if (missing) out.push(`${missing} customers are not visited`);
  if (twice) out.push(`${twice} customers are visited more than once`);
  return out;
}
