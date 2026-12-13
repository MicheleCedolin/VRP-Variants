// Shared by bench.mjs (Node) and bench.html (browser): load an instance in the
// plain-text format into the WASM heap, then time pv_solve_simple().
// Timing covers the whole solve (neighbourhoods, initial solution, ILS) and
// excludes instance creation, exactly like the native "runtime" field.

export function parseInstance(text) {
  // first line: nd nc dims nvt [ns [nx [nvx]]]  (ns = number of pickup-and-delivery requests, optional; nx = 5: prize,
  // required, release time, client group (-1: none) and position in the group at the end of every client row; nvx = 3: maximum number of reloads, reload depots and routing
  // profile at the end of every vehicle type; with profiles one matrix pair per profile)
  const eol = text.indexOf("\n");
  const head = text.slice(0, eol).split(/\s+/).filter(Boolean).map(Number);
  const [nd, nc, dims, nvt] = head;
  const ns = head[4] ?? 0;
  const nx = head[5] ?? 0;
  const nvx = head[6] ?? 0;
  const tok = text.slice(eol).split(/\s+/).filter(Boolean).map(BigInt);
  let at = 0;
  const take = (n) => { const a = tok.slice(at, at + n); at += n; return a; };
  const nl = nd + nc + 2 * ns;
  const xy = [];
  for (let i = 0; i < nl; i++) xy.push(take(2));
  const depot = take(3 * nd);
  const client = [], del = [], pick = [], extra = [];
  for (let i = 0; i < nc; i++) { client.push(...take(3)); del.push(...take(dims)); pick.push(...take(dims)); extra.push(...take(nx)); }
  const vt = [], cap = [], vx = [];
  for (let t = 0; t < nvt; t++) { vt.push(...take(10)); cap.push(...take(dims)); vx.push(...take(nvx)); }
  const ship = take(ns * (8 + dims));
  let nprof = 1;  // one matrix pair per routing profile (the largest profile of a vehicle type plus one)
  for (let t = 0; t < nvt && nvx; t++) nprof = Math.max(nprof, Number(vx[t * nvx + 2]) + 1);
  const dist = take(nprof * nl * nl), dur = take(nprof * nl * nl);
  return { nd, nc, ns, nl, dims, nvt, x: xy.map((p) => p[0]), y: xy.map((p) => p[1]),
           depot, client, del, pick, extra, ship, vt, vx, cap, dist, dur };
}

export function createInstance(M, p) {
  const ptrs = [];
  const put = (arr) => {
    const ptr = M._malloc(Math.max(arr.length * 8, 8));
    M.HEAP64.set(BigInt64Array.from(arr), ptr / 8);  // read HEAP64 fresh: memory may grow
    ptrs.push(ptr);
    return ptr;
  };
  const a = [p.x, p.y, p.depot, p.client, p.del, p.pick, p.ship, p.vt, p.cap, p.dist, p.dur, p.extra, p.vx].map(put);
  const inst = p.extra.length || p.vx.length
    ? M._pv_instance_create_x(p.nd, p.nc, p.ns, p.nl, p.dims, a[0], a[1], a[2], a[3], a[4], a[5],
                              p.extra.length ? a[11] : 0, a[6], p.nvt, a[7], p.vx.length ? a[12] : 0, a[8], a[9], a[10])
    : M._pv_instance_create_pd(p.nd, p.nc, p.ns, p.nl, p.dims, a[0], a[1], a[2], a[3], a[4], a[5], a[6],
                               p.nvt, a[7], a[8], a[9], a[10]);
  if (!inst) throw new Error("instance error: " + M.UTF8ToString(M._pv_last_error()));
  // The engine copies everything it needs while building the instance.
  for (const ptr of ptrs) M._free(ptr);
  return { inst, free: () => M._pv_instance_free(inst) };
}

export function timeSolve(M, inst, seed, iters) {
  const t0 = performance.now();
  const res = M._pv_solve_simple(inst, seed, BigInt(iters), 0, 0);
  const ms = performance.now() - t0;
  if (!res) throw new Error("solve error: " + M.UTF8ToString(M._pv_last_error()));
  const out = {
    ms,
    cost: Number(M._pv_result_cost(res)),
    iterations: Number(M._pv_result_iterations(res)),
    feasible: M._pv_result_feasible(res),
  };
  M._pv_result_free(res);
  return out;
}

export async function runCases(M, cases, loadText) {
  const results = [];
  for (const c of cases) {
    const handle = createInstance(M, parseInstance(await loadText(c.file)));
    const runs = [];
    for (let r = 0; r < c.repeats; r++) runs.push(timeSolve(M, handle.inst, c.seed, c.iters));
    handle.free();
    results.push({ name: c.name, iters: c.iters, runs });
  }
  return results;
}
