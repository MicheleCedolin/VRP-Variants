// Parallel runs ("multi-start") of the same instance: every run is a worker.js with its own WebAssembly engine and its own
// seed, and the best result wins. The Aggregator turns the messages of the k workers into the single stream that the page
// already understands ({type: "progress" | "done" | "error"}), so the page code that draws figures, chart and routes does
// not change. It has no browser dependency (tested in Node: wasm/test/pool.test.mjs).
//
// Run i uses seed + i, so with an iteration limit the result is still reproducible: it is the best of the single runs
// with seeds seed, seed + 1, ..., seed + k - 1 (ties go to the lower seed). Iterations are summed over the runs, the time
// is the wall time of the slowest run.

const SEED_LIMIT = 2 ** 31; // the page limits the seed to this range; the engine takes an unsigned 32-bit seed

export const seedFor = (seed, i) => (seed + i) % SEED_LIMIT;

// Largest number of parallel runs that makes sense on this device: one core each, at most 8.
export function maxParallel(hardwareConcurrency) {
  const n = Number.isFinite(hardwareConcurrency) && hardwareConcurrency > 0 ? Math.floor(hardwareConcurrency) : 2;
  return Math.max(1, Math.min(8, n));
}

export class Aggregator {
  constructor(k) {
    this.k = k;
    this.runs = Array.from({ length: k }, () => ({ iteration: 0, elapsed: 0, cost: null, result: null, done: null }));
    this.sent = null; // the best (run, cost) whose routes were last passed on
  }

  // Index of the run with the lowest cost (a run without a feasible solution has cost null); ties: the lower index.
  best() {
    let b = -1;
    this.runs.forEach((r, i) => {
      if (r.cost !== null && (b < 0 || r.cost < this.runs[b].cost)) b = i;
    });
    return b;
  }

  totals() {
    return {
      iteration: this.runs.reduce((a, r) => a + r.iteration, 0),
      elapsed: this.runs.reduce((a, r) => Math.max(a, r.elapsed), 0),
    };
  }

  progress() {
    const b = this.best();
    const msg = { type: "progress", ...this.totals(), cost: b < 0 ? null : this.runs[b].cost, runs: this.k, best: b };
    // routes only when the best solution of the whole group changed: the page redraws them
    if (b >= 0 && this.runs[b].result && (!this.sent || this.sent.index !== b || this.sent.cost !== this.runs[b].cost)) {
      msg.result = this.runs[b].result;
      this.sent = { index: b, cost: this.runs[b].cost };
    }
    return msg;
  }

  finish() {
    let b = -1;
    this.runs.forEach((r, i) => {
      if (r.done.result && r.done.result.feasible && r.cost !== null && (b < 0 || r.cost < this.runs[b].cost)) b = i;
    });
    const pick = b < 0 ? 0 : b; // nothing feasible: the first run's (infeasible) result, as the page shows it
    return {
      type: "done", ...this.totals(), cost: this.runs[pick].cost, result: this.runs[pick].done.result,
      stopped: this.runs.some((r) => r.done.stopped), runs: this.k, best: pick,
    };
  }

  // One message of worker i; returns the message for the page, or null when there is nothing to pass on ("ready").
  update(i, msg) {
    const r = this.runs[i];
    if (msg.type === "progress") {
      Object.assign(r, { iteration: msg.iteration, elapsed: msg.elapsed, cost: msg.cost });
      if (msg.result) r.result = msg.result;
      return this.progress();
    }
    if (msg.type === "done") {
      Object.assign(r, { iteration: msg.iteration, elapsed: msg.elapsed, cost: msg.cost, result: msg.result, done: msg });
      return this.runs.every((x) => x.done) ? this.finish() : this.progress();
    }
    if (msg.type === "error") return { type: "error", message: msg.message };
    return null;
  }
}
