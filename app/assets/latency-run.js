// One run of the latency engine (wasm/latency, the GRASP + RVND solver of the LLRP repository) on a document: writes the
// instance text into the engine's in-memory file system, runs the command line, reads the routes back and checks them
// with an evaluation that does not use the engine (model.js latencyOfRoutes, latencyProblems). Used by
// latency-worker.js and by the tests, which pass their own `makeEngine`.
import { latencyInstText, latencyOfRoutes, latencyProblems, LATENCY_FLAGS } from "./model.js";

export const LATENCY_ENGINE = "GRASP + RVND (LLRP repository, llrp_fast), WebAssembly";

// routes.csv of the engine, one line per route: instance, algorithm, seed, route number, depot, customers "a -> b -> c",
// arrival times, number of customers, load, route latency, end time (customers numbered from 0)
export function parseRoutes(text) {
  return text.split(/\r?\n/).filter((l) => l.trim()).map((l) => {
    const f = l.split(",");
    const list = f[5].replace(/"/g, "").trim();
    return { vehicleType: 0, visits: list === "" ? [] : list.split("->").map((v) => Number(v.trim())) };
  });
}

// trace.csv: instance, algorithm, seed, iteration, seconds, best cost so far
export function parseTrace(text, scale) {
  return text.split(/\r?\n/).filter((l) => l.trim()).map((l) => {
    const f = l.split(",");
    return { t: Number(f[4]), cost: Math.round(Number(f[5]) * scale) };
  });
}

const field = (lines, key) => {
  const l = lines.find((x) => x.startsWith(key + " "));
  return l ? l.slice(key.length + 1).trim() : null;
};

export async function runLatency(makeEngine, doc, { seed, timeLimit, maxIterations }) {
  const lines = [];
  const M = await makeEngine({ print: (s) => lines.push(String(s)), printErr: (s) => lines.push("[stderr] " + s) });
  M.FS.writeFile("/instance.inst", latencyInstText(doc));
  const cmd = `--instance /instance.inst --seed ${seed} ${LATENCY_FLAGS} --max-iter ${maxIterations || 2000000000} --time ${timeLimit} --out /r`;
  let rc;
  try {
    rc = M.ccall("latency_run", "number", ["string"], [cmd]);
  } catch (e) { // the engine ends the program on a bad instance (exit code 2); what it printed says why
    throw new Error(`The latency engine stopped: ${lines.filter((l) => /^\[stderr\]|error|Error/.test(l)).join(" ") || String(e && e.message || e)}`);
  }
  if (rc !== 0) throw new Error(`The latency engine stopped with code ${rc}: ${lines.filter((l) => l.startsWith("[")).join(" ")}`);
  const read = (name) => { try { return M.FS.readFile(name, { encoding: "utf8" }); } catch (_) { return ""; } };
  const routes = parseRoutes(read("/r.routes.csv"));
  const trace = parseTrace(read("/r.trace.csv"), doc.scale);
  const engineLatency = Number(field(lines, "final_cost"));
  const problems = latencyProblems(doc, routes);
  if (problems.length) throw new Error("The engine returned a solution that is not valid: " + problems.join("; ") + ".");
  const check = latencyOfRoutes(doc, routes);
  if (!(Math.abs(check.total - engineLatency) <= 1e-6 * Math.max(1, check.total)))
    throw new Error(`The engine reports a latency of ${engineLatency}, the independent evaluation gives ${check.total}.`);
  return {
    feasible: true,
    cost: Math.round(check.total * doc.scale),
    distance: Math.round(check.routes.reduce((s, r) => s + r.end, 0) * doc.scale),
    iterations: Number(field(lines, "iterations")),
    routes, trace, engineLatency, latency: check,
    stop: field(lines, "stop"), cpu: Number(field(lines, "cpu_s")),
  };
}
