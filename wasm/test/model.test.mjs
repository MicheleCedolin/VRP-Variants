// Unit test of the instance model (app/assets/model.js): the backhaul rule (VRPB) in tables and examples.
//   node model.test.mjs <app dir>
import { pathToFileURL } from "node:url";
import path from "node:path";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";

const app = path.resolve(process.argv[2]);
const m = await import(pathToFileURL(path.join(app, "assets/model.js")).href);
const BLOCK = 2 ** 44;

// A table with two deliveries and two backhauls (the first row is the depot).
const table = `x,y,demand,backhaul
0,0,0,0
10,0,5,0
0,10,4,0
-10,0,0,3
0,-10,0,6`;
const doc = m.csvToDoc(table, { capacity: 20, vehicles: 4, rounding: "round", name: "t" });
assert.equal(doc.matrices.backhaul, true);
assert.deepEqual(doc.pickup, [[0], [0], [3], [6]]);
assert.deepEqual(doc.delivery, [[5], [4], [0], [0]]);
const { dist, dur } = m.buildMatrices(doc);
const n = 5, at = (i, j) => dist[i * n + j];
// depot -> backhaul and backhaul -> linehaul are blocked; everything else is the rounded Euclidean distance
for (const b of [3, 4]) assert.equal(at(0, b), BLOCK, `depot -> backhaul ${b}`);
for (const b of [3, 4]) for (const l of [1, 2]) assert.equal(at(b, l), BLOCK, `backhaul ${b} -> linehaul ${l}`);
assert.equal(at(0, 1), 10);
assert.equal(at(1, 3), 20);      // linehaul -> backhaul is allowed and normal
assert.equal(at(3, 4), 14);      // backhaul -> backhaul
assert.equal(at(3, 0), 10);      // backhaul -> depot
assert.equal(at(1, 2), 14);      // linehaul -> linehaul
assert.deepEqual(dur, dist);     // the duration matrix has the rule too, as in PyVRP
assert.ok(m.features(doc).includes("deliveries before pickups"));
assert.equal(m.canFleetFirst(doc), false);
assert.match(m.fleetFirstBlocker(doc), /before pickups/);

// open routes keep the rule and only zero the way back to the depot
const open = m.buildMatrices({ ...doc, open: true }).dist;
for (const b of [3, 4]) assert.equal(open[0 * n + b], BLOCK);
for (let c = 1; c < n; c++) assert.equal(open[c * n + 0], 0);

// the rule can be switched off: then pickups are plain pickups, nothing is blocked
const free = m.csvToDoc(table, { capacity: 20, vehicles: 4, rounding: "round", name: "t", backhaulFirst: false });
assert.equal(free.matrices.backhaul, undefined);
assert.ok(!m.buildMatrices(free).dist.includes(BLOCK));
assert.equal(m.canFleetFirst(free), true);

// a customer with both quantities is only allowed without the rule
const both = "x,y,demand,backhaul\n0,0,0,0\n5,0,2,2\n0,5,3,0\n";
assert.throws(() => m.csvToDoc(both, { capacity: 10, vehicles: 2, rounding: "round" }), /either a demand or a backhaul/);
assert.equal(m.csvToDoc(both, { capacity: 10, vehicles: 2, rounding: "round", backhaulFirst: false }).matrices.backhaul, undefined);
assert.ok(m.features(m.csvToDoc(both, { capacity: 10, vehicles: 2, rounding: "round", backhaulFirst: false })).includes("simultaneous pickup and delivery"));

// a table without a backhaul column is unchanged: no rule, no pickups
const plain = m.csvToDoc("x,y,demand\n0,0,0\n5,0,2\n0,5,3\n", { capacity: 10, vehicles: 2, rounding: "round" });
assert.equal(plain.matrices.backhaul, undefined);
assert.ok(plain.pickup.every((p) => p[0] === 0));
assert.equal(m.canFleetFirst(plain), true);
assert.equal(m.fleetFirstBlocker(plain), "");

// a backhaul quantity above the capacity is rejected, like a demand
assert.throws(() => m.csvToDoc("x,y,demand,backhaul\n0,0,0,0\n5,0,0,30\n0,5,3,0\n", { capacity: 10, vehicles: 2, rounding: "round" }), /exceeds the vehicle capacity/);

// the bundled VRPB example carries the rule
const ex = JSON.parse(await readFile(path.join(app, "examples/X-n101-50-k13.json"), "utf8"));
assert.equal(ex.variant, "VRPB");
assert.equal(ex.matrices.backhaul, true);
assert.equal(m.canFleetFirst(ex), false);
const exd = m.buildMatrices(ex).dist, N = ex.nd + ex.nc;
assert.equal(exd.filter((v) => v === BLOCK).length, 50 + 50 * 50);   // 50 depot->backhaul + 50 backhaul x 50 linehaul
assert.ok(exd.every((v) => v === BLOCK || v < 2000));
console.log("OK   backhaul rule (VRPB): matrices, open routes, tables, example, fewer-vehicles-first blocked");

// ---- pickup-and-delivery requests (PDPTW) ----
const li = JSON.parse(await readFile(path.join(app, "examples/lc101.json"), "utf8"));
assert.equal(li.variant, "PDPTW");
assert.equal(li.nc, 0);
assert.equal(li.ns, 53);
assert.equal(m.numLocations(li), 1 + 2 * 53);
assert.equal(li.x.length, 107);
// the matrices follow the engine's order: Euclidean distance x 1000, rounded
const ld = m.buildMatrices(li).dist, NL = 107;
assert.equal(ld.length, NL * NL);
for (const [i, j] of [[0, 1], [1, 2], [5, 90], [106, 0]]) {
  assert.equal(ld[i * NL + j], Math.round(1000 * Math.hypot(li.x[i] - li.x[j], li.y[i] - li.y[j])), `dist ${i} ${j}`);
}
// labels: customers by number, requests as P / D
assert.equal(m.visitLabel(li, 0), "P1");
assert.equal(m.visitLabel(li, 1), "D1");
assert.equal(m.visitLabel(li, 2 * 52 + 1), "D53");
assert.equal(m.visitLabel({ nc: 3, ns: 1 }, 2), "3");
assert.equal(m.visitLabel({ nc: 3, ns: 1 }, 3), "P1");
// arrays for the engine: one row of 8 + dims values per request
const arr = m.docToArrays(li);
assert.equal(arr.ns, 53);
assert.equal(arr.nl, 107);
assert.equal(arr.ship.length, 53 * (8 + li.dims));
assert.equal(arr.ship[0], 1n);      // pickup location of request 1 (after the depot)
assert.equal(arr.ship[1], 2n);      // its delivery location
assert.equal(arr.ship[8], BigInt(li.shipments[0][6]));  // amount
// fewer vehicles first: M above every star-route cost (each pickup and delivery counts as a stop)
const M = m.fleetFirstCost(li);
let star = 0;
for (let k = 1; k < NL; k++) star += ld[k] + ld[k * NL];
assert.equal(M, star + 1);
// load of a route: pickup of request 1 and 2, delivery of 1, delivery of 2 -> two requests on board at most
const two = { nd: 1, nc: 0, ns: 2, pickup: [], delivery: [], shipments: [[0, 9, 0, 0, 9, 0, 10], [0, 9, 0, 0, 9, 0, 7]], vehicleTypes: [[1, 0, 0, 0, 0, 9, 9, 9, 1, 0]], capacity: [[100]] };
const flat = { dist: new Array(25).fill(1), dur: new Array(25).fill(0) };
const st = m.routeStats(two, { vehicleType: 0, visits: [0, 2, 1, 3] }, flat);
assert.equal(st.load, 17);
assert.equal(st.dist, 5);
assert.equal(m.routeStats(two, { vehicleType: 0, visits: [0, 1, 2, 3] }, flat).load, 10);
assert.ok(m.features(li).includes("pickup and delivery pairs"));
assert.ok(m.features(li).includes("time windows"));
console.log("OK   pickup and delivery requests (PDPTW): matrices, labels, engine arrays, fleet cost, route load");

// Hard limit on the number of vehicles
{
  const cvrp = JSON.parse(await readFile(path.join(app, "examples/X-n101-k25.json"), "utf8"));
  const k0 = cvrp.vehicleTypes[0][0];
  assert.ok(m.canLimitFleet(cvrp));
  const lim = m.limitFleet(cvrp, 30);
  assert.equal(lim.vehicleTypes[0][0], Math.min(k0, 30));
  assert.equal(lim.maxVehicles, 30);
  assert.equal(m.limitFleet(cvrp, k0 + 5).vehicleTypes[0][0], k0); // never more than the instance allows
  assert.equal(cvrp.vehicleTypes[0][0], k0); // the loaded instance is not changed
  // it reaches the engine arrays: the vehicle count is the first number of the vehicle type
  assert.equal(m.docToArrays(m.limitFleet(cvrp, 30)).vt[0], BigInt(Math.min(k0, 30)));
  assert.ok(m.features(lim).includes("at most 30 vehicles"));
  // fewest vehicles for the load alone: total demand over capacity, rounded up
  const total = cvrp.delivery.reduce((a, q) => a + q[0], 0), cap = cvrp.capacity[0][0];
  assert.equal(m.minVehicles(cvrp), Math.ceil(total / cap));
  // the limit and "fewer vehicles first" work together: the extra cost does not change the vehicle count
  assert.equal(m.docToArrays({ ...lim, fleetFirst: true }).vt[0], BigInt(Math.min(k0, 30)));
  // not offered with several vehicle types; PDPTW requests have no simple load bound
  const hf = JSON.parse(await readFile(path.join(app, "examples/X101-FSMFD.json"), "utf8"));
  assert.ok(!m.canLimitFleet(hf) && m.limitFleetBlocker(hf) !== "");
  assert.equal(m.minVehicles(li), 0);
  const tiny = m.csvToDoc("x,y,demand\n0,0,0\n5,0,6\n0,5,6\n3,3,6\n", { capacity: 10, vehicles: 3, rounding: "round", name: "t" });
  assert.equal(m.minVehicles(tiny), 2); // 18 over 10, rounded up
  console.log("OK   maximum number of vehicles: engine arrays, never above the instance, combined with fewer vehicles first, lower bound from the load");
}

// ---- optional customers with prizes (PCVRPTW): tables, engine arrays, unvisited customers, what is not offered
{
  const exact = await import(pathToFileURL(path.join(app, "assets/exact.js")).href);
  // a customer with a prize is optional, one without a prize is required; a prize is in the units of the distances
  // (times the scale: 10 for the DIMACS rounding)
  const t = "x,y,demand,prize\n0,0,0,0\n5,0,2,0\n0,5,3,7\n3,3,1,2.5\n";
  const d = m.csvToDoc(t, { capacity: 10, vehicles: 2, rounding: "round", name: "t" });
  assert.deepEqual(d.prize, [0, 7, 2]);
  assert.ok(m.hasPrizes(d));
  const dd = m.csvToDoc(t, { capacity: 10, vehicles: 2, rounding: "dimacs", name: "t" });
  assert.deepEqual(dd.prize, [0, 70, 25]);
  assert.ok(m.features(d).includes("optional customers with prizes"));
  // engine arrays: prize, required, release time, group (-1: none) and position in the group per customer (a customer
  // with a prize is not required)
  assert.deepEqual(m.docToArrays(d).extra, [0n, 1n, 0n, -1n, 0n, 7n, 0n, 0n, -1n, 0n, 2n, 0n, 0n, -1n, 0n]);
  // without a prize column, or with all prizes zero, nothing changes: no extras, no tag
  const plain = m.csvToDoc("x,y,demand\n0,0,0\n5,0,2\n0,5,3\n", { capacity: 10, vehicles: 2, rounding: "round", name: "t" });
  assert.ok(!m.hasPrizes(plain) && plain.prize === undefined);
  assert.deepEqual(m.docToArrays(plain).extra, []);
  const zero = m.csvToDoc("x,y,demand,prize\n0,0,0,0\n5,0,2,0\n0,5,3,0\n", { capacity: 10, vehicles: 2, rounding: "round", name: "t" });
  assert.ok(!m.hasPrizes(zero) && zero.prize === undefined);
  assert.throws(() => m.csvToDoc("x,y,demand,prize\n0,0,0,0\n5,0,2,-1\n0,5,3,0\n", { capacity: 10, vehicles: 2, rounding: "round" }), /prize/);
  // customers that no route visits, and their prizes
  const u = m.uncollected(d, [{ vehicleType: 0, visits: [1] }]);
  assert.deepEqual(u, { count: 2, prize: 0 + 2 });
  assert.deepEqual(m.uncollected(d, [{ vehicleType: 0, visits: [0, 1, 2] }]), { count: 0, prize: 0 });
  assert.deepEqual(m.notVisited(d, [{ vehicleType: 0, visits: [1] }]), [1, 3]);
  // the extra cost per vehicle could not be told apart from the prizes; the load gives no lower bound for the fleet
  assert.ok(!m.canFleetFirst(d) && /optional/.test(m.fleetFirstBlocker(d)));
  assert.ok(m.canFleetFirst(plain));
  assert.equal(m.minVehicles(d), 0);
  // the exact model does not cover them
  assert.equal(exact.checkExact(d).ok, false);
  assert.match(exact.checkExact(d).reason, /prizes/);
  assert.equal(exact.checkExact(plain).ok, true);
  // the bundled example: every customer has a prize, none is required
  const pc = JSON.parse(await readFile(path.join(app, "examples/C1_10_1.json"), "utf8"));
  assert.equal(pc.prize.length, pc.nc);
  assert.ok(pc.prize.every((p) => p > 0));
  const ex = m.docToArrays(pc).extra;
  assert.equal(ex.length, 5 * pc.nc);
  assert.ok(ex.every((v, i) => (i % 5 === 0 ? v > 0n : i % 5 === 3 ? v === -1n : v === 0n)));
  assert.ok(!m.canFleetFirst(pc));
  console.log("OK   optional customers with prizes: tables, engine arrays, unvisited customers, fleet rules, exact model refused");
}

// ---- release times and several trips per vehicle (MTVRPTWR): tables, engine arrays, trips in a route, what is not offered
{
  const exact = await import(pathToFileURL(path.join(app, "assets/exact.js")).href);
  // a release column gives the time from which the goods of a customer are at the depot (times the scale)
  const t = "x,y,demand,release\n0,0,0,0\n4,0,4,0\n0,3,3,12.5\n3,3,1,0\n";
  const d = m.csvToDoc(t, { capacity: 5, vehicles: 2, rounding: "dimacs", name: "t", reload: true });
  assert.deepEqual(d.release, [0, 125, 0]);
  assert.ok(m.hasRelease(d) && m.hasReloads(d));
  assert.deepEqual(d.vehicleReload, [["inf", [0]]]);
  assert.ok(m.features(d).includes("release times") && m.features(d).includes("several trips per vehicle"));
  // engine arrays: prize, required, release time, group and position per customer; maximum reloads and reload depot mask per vehicle type
  const a = m.docToArrays(d);
  assert.deepEqual(a.extra, [0n, 1n, 0n, -1n, 0n, 0n, 1n, 125n, -1n, 0n, 0n, 1n, 0n, -1n, 0n]);
  assert.deepEqual(a.vx, [m.INT64_MAX, 1n, 0n]);
  // a reload depot is a bit of the mask, a finite number of reloads is passed on
  const two = { ...d, nd: 2, vehicleReload: [[3, [1]]] };
  assert.deepEqual(m.docToArrays({ ...d, vehicleReload: [[3, [0, 2]]] }).vx, [3n, 5n, 0n]);
  assert.equal(two.vehicleReload[0][0], 3);
  // without release column or reloading nothing changes: no extras, no vehicle extras, no tags
  const plain = m.csvToDoc("x,y,demand\n0,0,0\n5,0,2\n0,5,3\n", { capacity: 10, vehicles: 2, rounding: "round", name: "t" });
  assert.ok(!m.hasRelease(plain) && !m.hasReloads(plain) && plain.release === undefined && plain.vehicleReload === undefined);
  assert.deepEqual(m.docToArrays(plain).extra, []);
  assert.deepEqual(m.docToArrays(plain).vx, []);
  assert.throws(() => m.csvToDoc("x,y,demand,release\n0,0,0,0\n5,0,2,-1\n0,5,3,0\n", { capacity: 10, vehicles: 2, rounding: "round" }), /release/);
  // a route with a return to the depot: the capacity holds per trip, so the load is the largest over the trips
  const mats = m.buildMatrices(d);
  const st = m.routeStats(d, { vehicleType: 0, visits: [0, -1, 1, 2] }, mats);
  assert.equal(st.trips, 2);
  assert.equal(st.load, 4);
  assert.equal(m.routeStats(d, { vehicleType: 0, visits: [1, 2] }, mats).trips, 1);
  assert.equal(m.visitLabel(d, -1), "depot");
  assert.equal(m.visitLocation(d, -1), 0);
  assert.equal(m.visitLocation(d, 2), d.nd + 2);
  // the distance goes through the depot: depot -> 1 -> depot -> 2 -> 3 -> depot
  const dist = (i, j) => mats.dist[i * m.numLocations(d) + j];
  assert.equal(st.dist, dist(0, 1) + dist(1, 0) + dist(0, 2) + dist(2, 3) + dist(3, 0));
  // the load gives no lower bound on the fleet when a vehicle can make several trips
  assert.equal(m.minVehicles(d), 0);
  // open routes would make every return to the depot free, and the extra cost per vehicle was not checked for trips
  assert.ok(!m.canOpen(d) && /several trips/.test(m.openBlocker(d)));
  assert.ok(!m.canFleetFirst(d) && /several trips/.test(m.fleetFirstBlocker(d)));
  assert.ok(m.canOpen(plain) && m.openBlocker(plain) === "" && m.canFleetFirst(plain));
  // the exact model covers neither
  assert.equal(exact.checkExact(d).ok, false);
  assert.match(exact.checkExact(d).reason, /elease|trips/);
  assert.equal(exact.checkExact({ ...d, vehicleReload: undefined }).ok, false);
  assert.match(exact.checkExact({ ...d, vehicleReload: undefined }).reason, /elease/);
  // the map and the table skip the depot visit of a route; customers that no route visits are still found
  assert.deepEqual(m.notVisited({ ...d, prize: [0, 5, 5] }, [{ vehicleType: 0, visits: [0, -1, 2] }]), [2]);
  // the bundled example
  const mt = JSON.parse(await readFile(path.join(app, "examples/C201R0.25.json"), "utf8"));
  assert.equal(mt.release.length, mt.nc);
  assert.ok(mt.release.some((r) => r > 0));
  assert.deepEqual(mt.vehicleReload, [["inf", [0]]]);
  const mx = m.docToArrays(mt);
  assert.equal(mx.extra.length, 5 * mt.nc);
  assert.deepEqual(mx.vx, [m.INT64_MAX, 1n, 0n]);
  assert.equal(m.minVehicles(mt), 0);
  console.log("OK   release times and several trips per vehicle: tables, engine arrays, trips in a route, exact model refused");
}

// Site-dependent vehicles: per routing profile the customers a vehicle type may serve (SDVRPTW).
{
  const sd = JSON.parse(await readFile(path.join(app, "examples/PR01-SD.json"), "utf8"));
  const exact = await import(pathToFileURL(path.join(app, "assets/exact.js")).href);
  const n = m.numLocations(sd), nd = sd.nd;
  assert.ok(m.hasProfiles(sd));
  assert.equal(m.numProfiles(sd), 4);
  assert.deepEqual(sd.vehicleProfile, [0, 1, 2, 3]);
  assert.ok(m.features(sd).includes("site-dependent vehicles") && m.features(sd).includes("4 vehicle types"));
  // every profile is the distance matrix with the customers that the profile may not serve blocked, in both
  // directions, diagonal 0 (PyVRP's reader; the value is PROFILE_BLOCK, see model.js)
  const mats = m.buildMatrices(sd);
  assert.equal(mats.profiles.length, 4);
  assert.equal(mats.dist, mats.profiles[0].dist);
  for (let p = 0; p < 4; p++) {
    const ok = new Set(sd.allowed[p]);
    const { dist, dur } = mats.profiles[p];
    assert.equal(dur, dist, "duration equals distance when the matrix is a formula");
    for (let c = 0; c < sd.nc; c++) {
      const k = nd + c;
      if (ok.has(c)) {
        assert.ok(dist[0 * n + k] < m.PROFILE_BLOCK && dist[k * n + 0] < m.PROFILE_BLOCK);
      } else {
        assert.equal(dist[0 * n + k], m.PROFILE_BLOCK);
        assert.equal(dist[k * n + 0], m.PROFILE_BLOCK);
        assert.equal(dist[k * n + (nd + (c + 1) % sd.nc)], m.PROFILE_BLOCK);
        assert.equal(dist[k * n + k], 0);
      }
    }
  }
  // an allowed customer has the same distance in every profile that may serve it
  const both = [...Array(sd.nc).keys()].filter((c) => sd.allowed.every((a) => a.includes(c)));
  assert.ok(both.length >= 2);
  assert.equal(mats.profiles[0].dist[nd + both[0]], mats.profiles[3].dist[nd + both[0]]);
  // engine arrays: all distance matrices (one per profile) one after the other, vehicle extras with the profile
  const a = m.docToArrays(sd);
  assert.equal(a.dist.length, 4 * n * n);
  assert.equal(a.dur.length, 4 * n * n);
  assert.equal(a.dist[n * n + 1], BigInt(mats.profiles[1].dist[1]));
  assert.deepEqual(a.vx, [m.INT64_MAX, 0n, 0n, m.INT64_MAX, 0n, 1n, m.INT64_MAX, 0n, 2n, m.INT64_MAX, 0n, 3n]);
  // a route is measured with the matrix of its vehicle's profile: a customer that the type may not serve costs
  // PROFILE_BLOCK twice, one that it may serve its distance from the depot and back
  const blocked0 = [...Array(sd.nc).keys()].find((c) => !sd.allowed[0].includes(c));
  assert.ok(blocked0 !== undefined);
  const forbidden = m.routeStats(sd, { vehicleType: 0, visits: [blocked0] }, mats).dist;
  assert.equal(forbidden, 2 * m.PROFILE_BLOCK);
  const home = m.routeStats(sd, { vehicleType: 0, visits: [both[0]] }, mats).dist;
  assert.equal(home, mats.profiles[0].dist[nd + both[0]] + mats.profiles[0].dist[(nd + both[0]) * n]);
  // no profiles: one matrix pair, no vehicle extras, profile 0 for every type
  const plain = JSON.parse(await readFile(path.join(app, "examples/RC208.json"), "utf8"));
  assert.ok(!m.hasProfiles(plain) && m.numProfiles(plain) === 1 && m.vehicleProfile(plain, 0) === 0);
  assert.equal(m.buildMatrices(plain).profiles.length, 1);
  assert.deepEqual(m.docToArrays(plain).vx, []);
  assert.equal(m.docToArrays(plain).dist.length, m.numLocations(plain) ** 2);
  // open routes: every return to the depot is free in every profile (the blocked customers' rows too, as in the
  // Python parity tests), fewer vehicles first is not offered, the exact model refuses
  const open = { ...sd, open: true };
  assert.ok(m.canOpen(open) && m.openBlocker(open) === "");
  for (const { dist } of m.buildMatrices(open).profiles) for (let c = 0; c < sd.nc; c++) assert.equal(dist[(nd + c) * n + 0], 0);
  assert.ok(!m.canFleetFirst(sd) && /only some of the customers/.test(m.fleetFirstBlocker(sd)));
  assert.equal(exact.checkExact(sd).ok, false);
  assert.match(exact.checkExact(sd).reason, /Site-dependent/);
  // one vehicle type that may not serve every customer is still site dependent (and may be limited in number)
  const one = { ...sd, vehicleTypes: [sd.vehicleTypes[1]], capacity: [sd.capacity[1]], allowed: [sd.allowed[1]], vehicleProfile: [0] };
  assert.ok(m.hasProfiles(one) && m.canLimitFleet(one));
  assert.equal(exact.checkExact(one).ok, false);
  assert.match(exact.checkExact(one).reason, /Site-dependent/);
  assert.equal(m.docToArrays(one).dist.length, n * n);
  assert.equal(sd.truncated, undefined);
  console.log("OK   site-dependent vehicles: profile matrices, engine arrays, route distance per profile, open routes, exact model refused");
}

// Customer groups (GVRP): exactly one customer of every group is visited.
{
  const exact = await import(pathToFileURL(path.join(app, "assets/exact.js")).href);
  const gv = JSON.parse(await readFile(path.join(app, "examples/M-n101-k10-C34-V4.json"), "utf8"));
  assert.ok(m.hasGroups(gv));
  assert.equal(gv.groups.length, 30);
  const members = gv.groups.flat();
  assert.equal(new Set(members).size, members.length, "a customer is in at most one group");
  assert.ok(members.every((c) => c >= 0 && c < gv.nc));
  assert.equal(gv.nc - members.length, 4, "the customers that are in no group are always visited");
  assert.ok(m.features(gv).includes("one customer per group"));
  // engine arrays: a customer in a group is not required and carries its group and its position in the group
  const { group, position } = m.groupIndex(gv);
  const a = m.docToArrays(gv);
  assert.equal(a.extra.length, 5 * gv.nc);
  for (let c = 0; c < gv.nc; c++) {
    const row = a.extra.slice(5 * c, 5 * c + 5);
    if (group[c] < 0) assert.deepEqual(row, [0n, 1n, 0n, -1n, 0n]);
    else assert.deepEqual(row, [0n, 0n, 0n, BigInt(group[c]), BigInt(position[c])]);
  }
  assert.equal(position[gv.groups[7][3]], 3);
  assert.deepEqual(a.vx, []);
  // how the groups are served: one visit per group is feasible, two in one group is not
  const oneEach = [{ vehicleType: 0, visits: [...gv.groups.map((g) => g[0]), ...[...Array(gv.nc).keys()].filter((c) => group[c] < 0)] }];
  const s1 = m.groupsServed(gv, oneEach);
  assert.deepEqual(s1, { groups: 30, served: 30, visited: 34 });
  const twice = [{ vehicleType: 0, visits: [...oneEach[0].visits, gv.groups[0][1]] }];
  assert.equal(m.groupsServed(gv, twice).served, 29);
  // fewer vehicles first, the load bound on the fleet and the exact model do not apply
  assert.ok(!m.canFleetFirst(gv) && /group/.test(m.fleetFirstBlocker(gv)));
  assert.equal(m.minVehicles(gv), 0);
  assert.equal(m.minVehicles({ ...gv, groups: undefined }) > 0, true);
  assert.equal(exact.checkExact(gv).ok, false);
  assert.match(exact.checkExact(gv).reason, /groups/);
  // open routes are only a matrix change and stay available
  assert.ok(m.canOpen(gv) && m.openBlocker(gv) === "");
  // tables: a group column; customers with the same value form a group in the order of the rows, a group of one
  // customer is no choice (that customer is required), and a customer in a group cannot have a prize
  const t = "x,y,demand,group\n0,0,0,\n5,0,2,a\n0,5,3,a\n3,3,1,b\n9,9,1,a\n8,1,1,\n";
  const d = m.csvToDoc(t, { capacity: 10, vehicles: 3, rounding: "round", name: "t" });
  assert.deepEqual(d.groups, [[0, 1, 3]]);
  assert.deepEqual(m.docToArrays(d).extra, [0n, 0n, 0n, 0n, 0n, 0n, 0n, 0n, 0n, 1n, 0n, 1n, 0n, -1n, 0n, 0n, 0n, 0n, 0n, 2n, 0n, 1n, 0n, -1n, 0n]);
  assert.ok(m.features(d).includes("one customer per group"));
  const none = m.csvToDoc("x,y,demand\n0,0,0\n5,0,2\n0,5,3\n", { capacity: 10, vehicles: 2, rounding: "round", name: "t" });
  assert.ok(none.groups === undefined && !m.hasGroups(none));
  assert.deepEqual(m.docToArrays(none).extra, []);
  assert.throws(() => m.csvToDoc("x,y,demand,prize,group\n0,0,0,0,\n5,0,2,5,a\n0,5,3,0,a\n", { capacity: 10, vehicles: 2, rounding: "round" }), /group cannot have a prize/);
  console.log("OK   customer groups (GVRP): tables, engine arrays, groups served, fleet rules, exact model refused");
}
