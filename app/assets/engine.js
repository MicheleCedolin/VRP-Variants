// Thin wrapper around the WebAssembly engine (wasm/src/pyvrp_engine.h): builds an instance from a
// document, runs a solver session in slices and reads results. Used by worker.js and by tests.
import createVrpEngine from "./engine/vrp_engine.mjs";
import { docToArrays, INT64_MAX } from "./model.js";

export const ENGINE_VERSION = "PyVRP 0.14.1 (iterated local search), WebAssembly";

export function loadEngine() {
  return createVrpEngine();
}

function lastError(M) {
  return M.UTF8ToString(M._pv_last_error());
}

// Copies the arrays into the WASM heap, builds the instance, frees the temporary copies.
export function createInstance(M, doc) {
  const p = docToArrays(doc);
  const ptrs = [];
  const put = (arr) => {
    const ptr = M._malloc(Math.max(arr.length * 8, 8));
    M.HEAP64.set(BigInt64Array.from(arr), ptr / 8); // read HEAP64 fresh: the heap may grow
    ptrs.push(ptr);
    return ptr;
  };
  const a = [p.x, p.y, p.depot, p.client, p.del, p.pick, p.ship, p.vt, p.cap, p.dist, p.dur].map(put);
  // optional customers with prizes, release times and reloading at depots need the extended constructor; every other
  // instance keeps the original one
  const inst = p.extra.length || p.vx.length
    ? M._pv_instance_create_x(p.nd, p.nc, p.ns, p.nl, p.dims, a[0], a[1], a[2], a[3], a[4], a[5], p.extra.length ? put(p.extra) : 0, a[6], p.nvt, a[7], p.vx.length ? put(p.vx) : 0, a[8], a[9], a[10])
    : M._pv_instance_create_pd(p.nd, p.nc, p.ns, p.nl, p.dims, a[0], a[1], a[2], a[3], a[4], a[5], a[6], p.nvt, a[7], a[8], a[9], a[10]);
  for (const ptr of ptrs) M._free(ptr);
  if (!inst) throw new Error("The instance was rejected: " + lastError(M));
  return inst;
}

export function readResult(M, res) {
  const routes = [];
  const nr = M._pv_result_num_routes(res);
  for (let r = 0; r < nr; r++) {
    const len = M._pv_result_route_length(res, r);
    const buf = M._malloc(Math.max(len * 4, 4));
    M._pv_result_route(res, r, buf);
    const visits = Array.from(M.HEAP32.subarray(buf / 4, buf / 4 + len));
    M._free(buf);
    routes.push({ vehicleType: M._pv_result_route_vehicle_type(res, r), visits });
  }
  const cost = M._pv_result_cost(res);
  return {
    feasible: M._pv_result_feasible(res) === 1,
    cost: cost === INT64_MAX ? null : Number(cost),
    distance: Number(M._pv_result_distance(res)),
    iterations: Number(M._pv_result_iterations(res)),
    routes,
  };
}

// A solver session over one instance.
export class Session {
  constructor(M, doc, seed) {
    this.M = M;
    this.inst = createInstance(M, doc);
    this.sess = M._pv_session_create(this.inst, seed >>> 0);
    if (!this.sess) {
      const msg = lastError(M);
      M._pv_instance_free(this.inst);
      throw new Error("The solver could not start: " + msg);
    }
  }

  // Up to maxIterations (null: no limit) iterations and at most `seconds` of wall time.
  step(maxIterations, seconds) {
    const n = this.M._pv_session_step(this.sess, maxIterations == null ? -1n : BigInt(maxIterations), seconds);
    if (n < 0n) throw new Error("The solver failed: " + lastError(this.M));
    return Number(n);
  }

  get iterations() {
    return Number(this.M._pv_session_iterations(this.sess));
  }

  // Cost of the best solution (null while it is infeasible).
  get bestCost() {
    const c = this.M._pv_session_best_cost(this.sess);
    return c === INT64_MAX ? null : Number(c);
  }

  snapshot() {
    const res = this.M._pv_session_result(this.sess);
    try {
      return readResult(this.M, res);
    } finally {
      this.M._pv_result_free(res);
    }
  }

  free() {
    if (this.sess) this.M._pv_session_free(this.sess);
    if (this.inst) this.M._pv_instance_free(this.inst);
    this.sess = this.inst = 0;
  }
}
