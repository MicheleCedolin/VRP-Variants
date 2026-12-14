// Unit test of the aggregator of parallel runs (app/assets/pool.js) with scripted worker messages.
//   node wasm/test/pool.test.mjs
import assert from "node:assert/strict";
import { Aggregator, seedFor, maxParallel } from "../../app/assets/pool.js";

const res = (cost, feasible = true) => ({ feasible, cost, distance: cost, iterations: 0, routes: [{ vehicleType: 0, visits: [cost] }] });
const prog = (iteration, elapsed, cost, result) => ({ type: "progress", id: 1, iteration, elapsed, cost, ...(result ? { result } : {}) });
const done = (iteration, elapsed, cost, result, stopped = false) => ({ type: "done", id: 1, iteration, elapsed, cost, result, stopped });
let n = 0;
const t = (name, fn) => { fn(); n++; console.log("OK  ", name); };

t("progress: the best run, summed iterations, slowest time, routes only when the best solution changes", () => {
  const a = new Aggregator(2);
  let m = a.update(0, prog(10, 0.1, 100, res(100)));
  assert.equal(m.cost, 100); assert.equal(m.best, 0); assert.equal(m.iteration, 10); assert.deepEqual(m.result, res(100));
  m = a.update(1, prog(7, 0.2, 90, res(90)));
  assert.equal(m.cost, 90); assert.equal(m.best, 1); assert.equal(m.iteration, 17); assert.equal(m.elapsed, 0.2); assert.deepEqual(m.result, res(90));
  m = a.update(0, prog(20, 0.3, 100));           // nothing new: no routes again
  assert.equal(m.cost, 90); assert.equal(m.iteration, 27); assert.equal(m.result, undefined);
  m = a.update(1, prog(15, 0.35, 85, res(85)));  // the best run improves
  assert.equal(m.cost, 85); assert.deepEqual(m.result, res(85));
  m = a.update(0, prog(30, 0.4, 80, res(80)));   // another run takes over
  assert.equal(m.best, 0); assert.equal(m.cost, 80); assert.deepEqual(m.result, res(80));
});

t("a run without a feasible solution does not count; all without: cost null, best -1, no routes", () => {
  const a = new Aggregator(2);
  let m = a.update(0, prog(5, 0.1, null));
  assert.equal(m.cost, null); assert.equal(m.best, -1); assert.equal(m.result, undefined);
  m = a.update(1, prog(5, 0.1, 70, res(70)));
  assert.equal(m.cost, 70); assert.equal(m.best, 1);
});

t("tie: the lower run (lower seed) wins", () => {
  const a = new Aggregator(3);
  a.update(2, prog(1, 0.1, 50, res(50)));
  a.update(1, prog(1, 0.1, 50, res(50)));
  const m = a.update(0, prog(1, 0.1, 50, res(50)));
  assert.equal(m.best, 0);
  a.update(0, done(10, 1, 50, res(50)));
  a.update(2, done(10, 1, 50, res(50)));
  const f = a.update(1, done(10, 1, 50, res(50)));
  assert.equal(f.type, "done"); assert.equal(f.best, 0);
});

t("done only after every run; the best feasible run's result; sums; stopped if any was stopped", () => {
  const a = new Aggregator(3);
  let m = a.update(2, done(100, 1.0, 95, res(95)));
  assert.equal(m.type, "progress");
  m = a.update(0, done(120, 1.1, 99, res(99), true));
  assert.equal(m.type, "progress");
  const f = a.update(1, done(110, 1.2, 90, res(90)));
  assert.equal(f.type, "done"); assert.equal(f.best, 1); assert.equal(f.cost, 90); assert.deepEqual(f.result, res(90));
  assert.equal(f.iteration, 330); assert.equal(f.elapsed, 1.2); assert.equal(f.stopped, true); assert.equal(f.runs, 3);
});

t("done without any feasible solution: the first run's result, cost null", () => {
  const a = new Aggregator(2);
  a.update(1, done(5, 0.5, null, res(0, false)));
  const f = a.update(0, done(6, 0.6, null, res(1, false)));
  assert.equal(f.type, "done"); assert.equal(f.best, 0); assert.equal(f.cost, null); assert.equal(f.result.feasible, false);
});

t("one run is the old behaviour: the messages pass through", () => {
  const a = new Aggregator(1);
  const m = a.update(0, prog(10, 0.1, 100, res(100)));
  assert.deepEqual(m, { type: "progress", iteration: 10, elapsed: 0.1, cost: 100, runs: 1, best: 0, result: res(100) });
  const f = a.update(0, done(20, 0.2, 90, res(90)));
  assert.equal(f.type, "done"); assert.equal(f.cost, 90); assert.equal(f.iteration, 20); assert.equal(f.stopped, false);
});

t("error passes through, ready is dropped", () => {
  const a = new Aggregator(2);
  assert.deepEqual(a.update(1, { type: "error", message: "boom" }), { type: "error", message: "boom" });
  assert.equal(a.update(0, { type: "ready" }), null);
});

t("seeds and the number of runs", () => {
  assert.equal(seedFor(1, 0), 1); assert.equal(seedFor(1, 3), 4);
  assert.equal(seedFor(2 ** 31 - 1, 1), 0);   // wraps inside the range the page allows
  assert.equal(maxParallel(undefined), 2); assert.equal(maxParallel(0), 2); assert.equal(maxParallel(1), 1);
  assert.equal(maxParallel(4), 4); assert.equal(maxParallel(64), 8); assert.equal(maxParallel(5.9), 5);
});

console.log(`${n} pool tests passed`);
