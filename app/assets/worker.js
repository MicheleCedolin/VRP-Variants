// Module worker: owns the WebAssembly engine and runs one solve at a time in ~100 ms slices, so that
// "stop" messages are handled between slices and the page gets live progress.
//
// main -> worker:  {type:"solve", id, doc, seed, timeLimit, maxIterations}   {type:"stop"}
// worker -> main:  {type:"ready"} {type:"progress", id, ...} {type:"done", id, ...} {type:"error", id, message}
// "id" is the number of the run, given by the page and sent back with every message of that run, so that a late message
// of an earlier run (for example one that was stopped) cannot be taken for a message of the next one.
import { loadEngine, Session, ENGINE_VERSION } from "./engine.js";

const SLICE_SECONDS = 0.1;
let M = null;
let stopRequested = false;
let busy = false;

const ready = loadEngine().then(
  (m) => { M = m; postMessage({ type: "ready", engine: ENGINE_VERSION }); },
  (e) => postMessage({ type: "error", message: "The engine could not be loaded: " + (e && e.message || e) }),
);

const yieldToEvents = () => new Promise((r) => setTimeout(r, 0));

async function solve({ id, doc, seed, timeLimit, maxIterations }) {
  let session = null;
  try {
    session = new Session(M, doc, seed);
    const t0 = performance.now();
    let lastCost = undefined;
    const elapsed = () => (performance.now() - t0) / 1000;

    const post = (type, withRoutes) => {
      const msg = { type, id, iteration: session.iterations, elapsed: elapsed(), cost: session.bestCost };
      if (withRoutes) Object.assign(msg, { result: session.snapshot() });
      postMessage(msg);
    };

    post("progress", true);
    lastCost = session.bestCost;

    while (!stopRequested) {
      const iters = session.iterations;
      const left = timeLimit - elapsed();
      if (left <= 0 || (maxIterations && iters >= maxIterations)) break;

      session.step(maxIterations ? maxIterations - iters : null, Math.max(Math.min(SLICE_SECONDS, left), 0.001));

      const cost = session.bestCost;
      const improved = cost !== lastCost;
      lastCost = cost;
      post("progress", improved && cost !== null);
      await yieldToEvents();
    }

    const result = session.snapshot();
    postMessage({ type: "done", id, iteration: session.iterations, elapsed: elapsed(), cost: session.bestCost, result,
                  stopped: stopRequested });
  } catch (e) {
    postMessage({ type: "error", id, message: String(e && e.message || e) });
  } finally {
    if (session) session.free();
    busy = false;
  }
}

onmessage = async (ev) => {
  const msg = ev.data;
  if (msg.type === "stop") {
    stopRequested = true;
  } else if (msg.type === "solve") {
    if (busy) { postMessage({ type: "error", id: msg.id, message: "The previous run is still stopping. Try again in a moment." }); return; }
    busy = true;
    stopRequested = false;
    await ready;
    if (!M) { busy = false; return; }
    solve(msg);
  }
};
