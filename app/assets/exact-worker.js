// Module worker for the exact solution (HiGHS, WebAssembly, MIT licence, https://highs.dev; highs-js by Ophir Lovasoa).
// It runs in its own worker so that the page stays responsive; nothing leaves the browser.
//
// main -> worker:  {type:"solve", doc, seconds, start}      start: routes of a known solution (or null)
// worker -> main:  {type:"started"} {type:"progress", lb, ub, nodes, seconds} {type:"incumbent", routes, cost, source}
//                  {type:"done", status, proven, routes, cost, lb, gap, nodes, seconds, vars, rows, cutRounds} {type:"error", message}
// Stop: the page terminates the worker (a running HiGHS call cannot be interrupted from a message) and keeps the last
// progress and incumbent it received.
import Highs from "./highs/highs.mjs";
import { solveExact } from "./exact.js";

let highs = null;
const getHighs = () => (highs = highs || Highs({ locateFile: (f) => new URL("highs/" + f, import.meta.url).href }));

onmessage = async (ev) => {
  const m = ev.data;
  if (m.type !== "solve") return;
  try {
    const h = await getHighs();
    postMessage({ type: "started" });
    const r = solveExact(h, m.doc, {
      seconds: m.seconds, start: m.start || null,
      report: (p) => postMessage({ type: "progress", ...p }),
      incumbent: (routes, cost, source) => postMessage({ type: "incumbent", routes, cost, source }),
    });
    postMessage({ type: "done", ...r });
  } catch (e) {
    postMessage({ type: "error", message: String((e && e.message) || e) });
  }
};
