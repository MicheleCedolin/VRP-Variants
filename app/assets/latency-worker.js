// Module worker of the latency problem: one run of the engine per message, in a fresh WebAssembly instance (the engine
// keeps its settings in global variables). The engine reports when the run ends (there is no progress and no way to
// ask it to stop early), so the page stops a run by ending this worker.
//
// main -> worker:  {type:"solve", doc, seed, timeLimit, maxIterations}
// worker -> main:  {type:"ready"} {type:"done", ...} {type:"error", message}
import createLatencyEngine from "./engine/latency_engine.mjs";
import { runLatency, LATENCY_ENGINE } from "./latency-run.js";

let wasmBinary = null;
const ready = fetch(new URL("./engine/latency_engine.wasm", import.meta.url)).then(
  (r) => { if (!r.ok) throw new Error("HTTP " + r.status); return r.arrayBuffer(); },
).then(
  (b) => { wasmBinary = b; postMessage({ type: "ready", engine: LATENCY_ENGINE }); },
  (e) => postMessage({ type: "error", message: "The latency engine could not be loaded: " + (e && e.message || e) }),
);

let busy = false;
onmessage = async (ev) => {
  const msg = ev.data;
  if (msg.type !== "solve" || busy) return;
  busy = true;
  await ready;
  if (!wasmBinary) { busy = false; return; }
  const t0 = performance.now();
  try {
    const res = await runLatency((o) => createLatencyEngine({ ...o, wasmBinary }), msg.doc, msg);
    postMessage({ type: "done", iteration: res.iterations, elapsed: (performance.now() - t0) / 1000, cost: res.cost,
                  result: { feasible: true, cost: res.cost, distance: res.distance, iterations: res.iterations, routes: res.routes },
                  trace: res.trace, latency: res.latency, stop: res.stop, stopped: false });
  } catch (e) {
    postMessage({ type: "error", message: String(e && e.message || e) });
  } finally {
    busy = false;
  }
};
