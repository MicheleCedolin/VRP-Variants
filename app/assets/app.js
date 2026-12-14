// Main thread: instance selection, controls, the solving worker, live results.
import "./offline.js";
import { csvToDoc, features, buildMatrices, routeStats, canFleetFirst, fleetFirstBlocker, canOpen, openBlocker, canLimitFleet, limitFleetBlocker, limitFleet, minVehicles, splitFleetCost, fleetFirstCost, visitLabel, hasPrizes, hasRelease, hasReloads, hasGroups, groupsServed, uncollected, notVisited, hasLatency, latencyOfRoutes } from "./model.js";
import { LATENCY_ENGINE } from "./latency-run.js";
import { drawMap, drawChart, fmt } from "./viz.js";
import { count } from "./count.js";
import { Aggregator, seedFor, maxParallel } from "./pool.js";
import { checkExact, buildModel, writeLP } from "./exact.js";

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids);
  return n;
};

const state = {
  base: null, doc: null, matrices: null, examples: [], engineReady: false, running: false,
  worker: null, workers: [], agg: null, runId: 0, lworker: null, ticker: null, points: [], result: null, run: null,
  exact: { worker: null, running: false, last: null, best: null, final: null, show: "heur", t0: 0 },
};

// ---------- number formatting in the instance's own units ----------
// One decimal for scales 10 (DIMACS), two for scale 1000 (the "exact" convention of pickup-and-delivery instances).
const fixed = (v, digits) => v.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const scaled = (v, scale) => (v === null || v === undefined ? "–" : scale > 1 ? fixed(v / scale, scale >= 1000 ? 2 : 1) : fmt(v));
const sec = (v) => v.toFixed(v < 10 ? 2 : 1) + " s";
// With "fewer vehicles first" the engine cost is vehicles x M + the original objective; show the objective.
const shown = (cost, doc) => (cost === null || cost === undefined || !doc.fleetFirst ? cost : splitFleetCost(cost, doc)[1]);

function setStatus(text, error = false) {
  const s = $("status");
  s.textContent = text;
  s.classList.toggle("err", error);
}
const announce = (text) => { $("announce").textContent = text; };
function setState(name) { document.body.dataset.state = name; }

function updateButtons() {
  const busy = state.running || state.exact.running;
  const ready = state.engineReady && state.doc && !busy;
  $("solveBtn").disabled = !ready;
  $("stopBtn").disabled = !state.running;
  $("parallel").disabled = busy || Boolean(state.doc && hasLatency(state.doc));
  document.querySelectorAll(".card, #csvUse, #openRoutes, .seg:not(#showSeg) button").forEach((b) => { b.disabled = busy; });
  $("openRoutes").disabled = busy || !(state.base && canOpen(state.base));
  $("fleetFirst").disabled = busy || !(state.base && canFleetFirst(state.base));
  $("maxVeh").disabled = busy || !(state.base && canLimitFleet(state.base));
  const eligible = Boolean(state.doc) && checkExact(state.doc).ok;
  $("exactBtn").disabled = !(eligible && !busy);
  $("exactStop").disabled = !state.exact.running;
  $("exactTime").disabled = $("exactStart").disabled = state.exact.running;
  $("lpBtn").disabled = !eligible;
}

// ---------- instance ----------
function showMessage(text) {
  const m = $("loadMsg");
  m.hidden = !text;
  m.textContent = text || "";
}

function setDoc(base) {
  state.base = base;
  $("maxVeh").value = ""; // a limit belongs to the instance it was typed for
  refresh();
}

// The instance as solved: the loaded one, with open routes and/or fewer vehicles first if the boxes are ticked.
// Best-known values of the standard problem do not apply to those variants, so they are dropped then.
function refresh() {
  const base = state.base;
  const allowOpen = canOpen(base);
  if (!allowOpen) $("openRoutes").checked = false;
  $("openNote").hidden = allowOpen;
  $("openNote").textContent = openBlocker(base);
  const latency = hasLatency(base); // routes are open by definition there
  const open = latency || ($("openRoutes").checked && allowOpen);
  const allowFleet = canFleetFirst(base);
  if (!allowFleet) $("fleetFirst").checked = false;
  $("fleetNote").hidden = allowFleet;
  $("fleetNote").textContent = fleetFirstBlocker(base);
  const fleetFirst = $("fleetFirst").checked && allowFleet;
  $("chartNote").hidden = !fleetFirst;
  const allowLimit = canLimitFleet(base);
  const k = Math.floor(Number($("maxVeh").value));
  // a limit at or above what the instance already allows changes nothing, so its best-known value stays
  const limited = allowLimit && k >= 1 && k < base.vehicleTypes[0][0];
  const note = $("maxVehNote");
  note.hidden = false;
  if (!allowLimit) note.textContent = limitFleetBlocker(base);
  else if (k >= 1) {
    const need = minVehicles(base);
    note.textContent = need && k < need
      ? `The load alone needs at least ${need} vehicles, so with ${k} no feasible solution exists.`
      : hasPrizes(base)
        ? `At most ${k} vehicles, with no extra cost per vehicle. Customers are optional, so the search chooses which of them to serve within this fleet.`
        : `At most ${k} vehicles, with no extra cost per vehicle: the search must serve every customer within this fleet.${need ? ` The load alone needs at least ${need}; time windows may need more.` : ""}`;
  } else note.hidden = true;
  let doc = { ...base, open, fleetFirst, bks: (open && !latency) || fleetFirst || limited ? null : base.bks };
  if (allowLimit && k >= 1) doc = limitFleet(doc, k);
  if (fleetFirst) doc.fleetM = fleetFirstCost(doc); // the extra cost per vehicle, computed once
  state.doc = doc;
  state.matrices = buildMatrices(doc);
  state.points = [];
  state.result = null;
  showMessage("");

  const info = $("instInfo");
  info.hidden = false;
  info.replaceChildren(
    el("div", {}, `${doc.ns ? `${doc.ns} pickup-and-delivery requests${doc.nc ? `, ${doc.nc} customers` : ""}` : `${doc.nc} customers`}, ${doc.nd} depot${doc.nd > 1 ? "s" : ""}, ${doc.vehicleTypes.length} vehicle type${doc.vehicleTypes.length > 1 ? "s" : ""}`),
    el("div", { className: "chips" }, ...[doc.variant, ...features(doc)].filter(Boolean).map((t) => el("span", { className: "chip" }, t))),
    el("div", {}, doc.bks ? `Best known objective: ${scaled(doc.bks, doc.scale)}`
      : open && !latency ? "Best-known values of the closed problem do not apply to open routes."
      : fleetFirst ? "Best-known values do not apply when the number of vehicles is minimised first."
      : limited ? "Best-known values do not apply when the number of vehicles is limited."
      : "No best-known value is shown for this instance."),
    ...(latency ? [el("div", {}, `The objective is the sum of the arrival times at the customers: every vehicle leaves the depot at time 0, drives at speed 1 along straight lines (distances are not rounded) and the way back does not count. At most ${fmt(doc.vehicleTypes[0][0])} vehicles, each carrying at most ${fmt(doc.capacity[0][0])}. Service times and time windows do not exist in this problem.`)] : []),
    ...(hasReloads(doc) ? [el("div", {}, `A vehicle may return to the depot to reload and make several trips: the capacity holds per trip${hasRelease(doc) ? ", and a trip cannot leave the depot before the release time of the customers it serves" : ""}.`)]
      : hasRelease(doc) ? [el("div", {}, "A trip cannot leave the depot before the release time of the customers it serves.")] : []),
    ...(hasPrizes(doc) ? [el("div", {}, "The objective is the distance plus the prizes of the customers that are not visited: a customer is worth visiting when the detour costs less than its prize.")] : []),
    ...(hasGroups(doc) ? [el("div", {}, `The customers are in ${fmt(doc.groups.length)} groups: exactly one customer of every group is visited, and the search chooses which. ${fmt(doc.nc - doc.groups.reduce((s, m) => s + m.length, 0))} customers are in no group and are always visited.`)] : []),
  );

  const refs = $("refs");
  refs.replaceChildren();
  if (doc.reference) {
    refs.append("Instance: " + doc.reference + " ");
    if (doc.doi) refs.append(el("a", { href: "https://doi.org/" + doc.doi, rel: "noopener" }, "doi:" + doc.doi));
  }

  setLatencyUI(latency);
  resetResults();
  resetExact();
  drawMap($("map"), doc, [], doc.open);
  drawChart($("chart"), [], null, 1);
  updateButtons();
  setState("idle");
  if (state.engineReady) setStatus("Ready.");
}

// The latency problem differs in words (objective = total latency) and in the engine (see solve()).
function setLatencyUI(on) {
  $("fCostLabel").textContent = on ? "Total latency" : "Objective";
  $("fDistLabel").textContent = on ? "Total route length" : "Distance";
  $("latencyNote").hidden = !on;
  $("parallelNote").hidden = on; // the latency engine is one run in its own worker; the input is disabled in updateButtons
}

function resetResults() {
  for (const id of ["fCost", "fDist", "fRoutes", "fIter", "fTime", "fGap", "fSkipped", "fPrize", "fGroups"]) $(id).textContent = "–";
  for (const id of ["fSkippedBox", "fPrizeBox"]) $(id).hidden = !hasPrizes(state.doc);
  $("fGroupsBox").hidden = !hasGroups(state.doc);
  $("dlBtn").disabled = true;
  $("routesBox").hidden = true;
}

async function loadExample(entry, card, byUser = false) {
  try {
    showMessage("");
    const r = await fetch("examples/" + entry.file);
    if (!r.ok) throw new Error(r.status + " " + r.statusText);
    const doc = await r.json();
    document.querySelectorAll(".card").forEach((c) => c.setAttribute("aria-checked", String(c === card)));
    setDoc(doc);
    if (byUser) count("example-variants");
  } catch (e) {
    showMessage("The example could not be loaded: " + e.message);
  }
}

async function initExamples() {
  try {
    const r = await fetch("examples/index.json");
    if (!r.ok) throw new Error(r.status + " " + r.statusText);
    state.examples = await r.json();
  } catch (e) {
    showMessage("The list of examples could not be loaded: " + e.message);
    return;
  }
  const box = $("exampleCards");
  const cards = state.examples.map((ex) => {
    const card = el("button", { type: "button", className: "card", role: "radio" },
      el("b", {}, ex.name),
      el("span", {}, `${ex.variant} · ${ex.requests ? `${ex.requests} requests` : `${ex.clients} customers`}${ex.depots > 1 ? ` · ${ex.depots} depots` : ""}${ex.vehicleTypes > 1 ? ` · ${ex.vehicleTypes} vehicle types` : ""}`));
    card.setAttribute("aria-checked", "false");
    card.addEventListener("click", () => loadExample(ex, card, true));
    return card;
  });
  box.replaceChildren(...cards);
  if (cards.length) loadExample(state.examples[0], cards[0]);
}

function useCsv() {
  try {
    const doc = csvToDoc($("csvText").value, {
      capacity: Number($("csvCap").value),
      vehicles: Number($("csvVeh").value) || 0,
      rounding: $("csvRound").value,
      backhaulFirst: $("csvBackhaul").checked,
      reload: $("csvReload").checked,
      latency: $("csvLatency").checked,
      name: "Your table",
    });
    document.querySelectorAll(".card").forEach((c) => c.setAttribute("aria-checked", "false"));
    setDoc(doc);
    count("table-variants");
  } catch (e) {
    showMessage(e.message);
  }
}

function initInstanceSource() {
  document.querySelectorAll(".seg button").forEach((b) =>
    b.addEventListener("click", () => {
      const csv = b.dataset.src === "csv";
      document.querySelectorAll(".seg button").forEach((x) => {
        x.classList.toggle("on", x === b);
        x.setAttribute("aria-pressed", String(x === b));
      });
      $("boxExample").hidden = csv;
      $("boxCsv").hidden = !csv;
    }));
  $("csvUse").addEventListener("click", useCsv);
  for (const id of ["openRoutes", "fleetFirst", "maxVeh"]) $(id).addEventListener("change", () => { if (state.base && !state.running) refresh(); });
  $("csvFile").addEventListener("change", async (ev) => {
    const f = ev.target.files[0];
    if (!f) return;
    if (f.size > 2_000_000) { showMessage("The file is larger than 2 MB."); return; }
    $("csvText").value = await f.text();
  });
}

// ---------- engine worker ----------
// Worker 0 is started with the page (the page is ready when its engine is). Parallel runs (several seeds at once, the best
// result wins; see pool.js) need more workers, each with its own engine: they are started on the first run that asks for
// them and kept for the next ones.
function startWorker(i = 0) {
  const w = new Worker("assets/worker.js", { type: "module" });
  w.onmessage = (ev) => onWorker(i, ev.data);
  w.onerror = (ev) => {
    state.running = false;
    if (i === 0) state.engineReady = false;
    setStatus(i === 0 ? "The engine could not be started. Your browser may not support WebAssembly in workers."
      : "A worker for the parallel runs could not be started. Set “Parallel runs” to 1.", true);
    setState("error");
    stopWorkers();
    updateButtons();
    ev.preventDefault();
  };
  state.workers[i] = w;
  if (i === 0) state.worker = w;
  return w;
}

const stopWorkers = () => state.workers.slice(0, state.run ? state.run.parallel : 1).forEach((w) => w.postMessage({ type: "stop" }));

function onWorker(i, msg) {
  if (msg.type === "ready") {
    if (i !== 0) return;
    state.engineReady = true;
    $("engineNote").dataset.engine = msg.engine;
    if (state.doc) setStatus("Ready.");
    updateButtons();
    return;
  }
  if (!state.running || !state.agg || msg.id !== state.runId) return; // a late message of an earlier run
  const out = state.agg.update(i, msg);
  if (!out) return;
  if (out.type === "progress") {
    onProgress(out);
  } else if (out.type === "done") {
    onProgress(out, true);
    finish(out);
  } else if (out.type === "error") {
    state.running = false;
    stopWorkers();
    setStatus(out.message, true);
    announce(out.message);
    setState("error");
    updateButtons();
  }
}

function onProgress(msg, final = false) {
  const { doc } = state;
  if (msg.result && (msg.result.feasible || final)) state.result = msg.result;
  if (msg.cost !== null && (!state.points.length || msg.cost < state.points[state.points.length - 1].cost))
    state.points.push({ t: msg.elapsed, cost: msg.cost });

  $("fCost").textContent = scaled(shown(msg.cost, doc), doc.scale);
  $("fIter").textContent = fmt(msg.iteration);
  $("fTime").textContent = sec(msg.elapsed);
  const gap = msg.cost !== null && doc.bks ? (100 * (shown(msg.cost, doc) - doc.bks)) / doc.bks : null;
  $("fGap").textContent = gap === null ? "–" : (Math.abs(gap) < 0.005 ? 0 : gap).toFixed(2) + " %"; // no "-0.00 %" when a best-known value is rounded
  if (state.result && (msg.result || final)) renderRoutes(state.result);
  drawChartNow(msg.elapsed);
  if (!final) {
    setStatus(`Solving… ${sec(msg.elapsed)} · ${fmt(msg.iteration)} iterations${msg.runs > 1 ? ` (${msg.runs} parallel runs together)` : ""} · ` +
      (msg.cost === null ? "no feasible solution yet" : `best ${scaled(shown(msg.cost, doc), doc.scale)}`));
  }
}

function drawChartNow(elapsed) {
  const { doc } = state;
  const d = doc.scale >= 1000 ? 2 : 1;
  const f = (v) => (doc.scale > 1 ? (Number.isInteger(+v.toFixed(d)) ? fmt(v) : fixed(v, d)) : fmt(v));
  const pts = state.points.map((p) => ({ t: p.t, cost: shown(p.cost, doc) / doc.scale }));
  const limit = state.run ? state.run.timeLimit : elapsed;
  drawChart($("chart"), pts, doc.bks ? doc.bks / doc.scale : null, state.run && !state.run.maxIterations ? limit : Math.max(elapsed, 1), f);
  if (doc.fleetFirst && pts.length) $("chart").setAttribute("aria-label", "Distance of the best solution over time; it can rise when a vehicle is saved");
}

function renderRoutes(res, figures = true) {
  const { doc, matrices } = state;
  if (figures) {
    $("fDist").textContent = scaled(res.distance, doc.scale);
    $("fRoutes").textContent = String(res.routes.length);
    if (hasPrizes(doc)) {
      const u = uncollected(doc, res.routes);
      $("fSkipped").textContent = `${fmt(u.count)} of ${fmt(doc.nc)}`;
      $("fPrize").textContent = scaled(u.prize, doc.scale);
    }
    if (hasGroups(doc)) {
      const g = groupsServed(doc, res.routes);
      $("fGroups").textContent = `${fmt(g.served)} of ${fmt(g.groups)}`;
    }
  }
  const colours = drawMap($("map"), doc, res.routes, doc.open);

  const multi = doc.vehicleTypes.length > 1;
  const lat = hasLatency(doc) ? latencyOfRoutes(doc, res.routes) : null;
  const head = el("tr", {}, ...["Route", ...(multi ? ["Vehicle type"] : []), doc.ns ? "Stops" : "Customers", "Load / capacity", "Distance", ...(lat ? ["Latency"] : []), "Visits"].map((h) => el("th", { scope: "col" }, h)));
  const rows = res.routes.map((r, k) => {
    const st = routeStats(doc, r, matrices);
    const visits = el("td", { className: "visits" }, r.visits.map((c) => visitLabel(doc, c)).join(" → "));
    return el("tr", {},
      el("td", {}, el("span", { className: "sw", style: `background:${colours[k]}` }), String(k + 1)),
      ...(multi ? [el("td", {}, String(r.vehicleType + 1))] : []),
      el("td", {}, String(r.visits.filter((c) => c >= 0).length)),
      el("td", {}, st.trips > 1 ? `${fmt(st.load)} / ${fmt(st.capacity)} per trip (${st.trips} trips)` : `${fmt(st.load)} / ${fmt(st.capacity)}`),
      el("td", {}, scaled(st.dist, doc.scale)),
      ...(lat ? [el("td", {}, scaled(Math.round(lat.routes[k].latency * doc.scale), doc.scale))] : []),
      visits);
  });
  $("routesTable").replaceChildren(el("thead", {}, head), el("tbody", {}, ...rows));
  $("routesBox").hidden = !rows.length;
  $("routesBox").querySelector("summary").textContent = figures ? "Routes" : "Routes (exact solution)";
}

function finish(msg) {
  const { doc } = state;
  state.running = false;
  const res = msg.result;
  state.result = res.feasible ? res : state.result;
  const text = res.feasible
    ? `${msg.stopped ? "Stopped" : "Done"} after ${sec(msg.elapsed)}, ${fmt(msg.iteration)} iterations${msg.runs > 1 ? ` in ${msg.runs} parallel runs, best from the run with seed ${seedFor(state.run.seed, msg.best)}` : ""}. ${hasLatency(doc) ? "Total latency" : "Best objective"} ${scaled(shown(msg.cost, doc), doc.scale)} with ${res.routes.length} routes${hasPrizes(doc) ? `, ${fmt(doc.nc - uncollected(doc, res.routes).count)} of ${fmt(doc.nc)} customers visited` : hasGroups(doc) ? `, ${fmt(groupsServed(doc, res.routes).visited)} of ${fmt(doc.nc)} customers visited (one per group)` : ""}.`
    : `No feasible solution after ${sec(msg.elapsed)}. Try a longer time limit${doc.id === "custom" ? ", more vehicles or a larger capacity" : ""}.`;
  setStatus(text, !res.feasible);
  announce(text);
  $("dlBtn").disabled = !state.result;
  state.run.final = { cost: msg.cost, iterations: msg.iteration, elapsed: msg.elapsed, stopped: !!msg.stopped,
                      bestSeed: msg.runs > 1 ? seedFor(state.run.seed, msg.best) : state.run.seed };
  setState(res.feasible ? "done" : "infeasible");
  if (res.feasible) count("solved-variants");
  if (state.exact.final) {
    const cmp = compareText(state.exact.final);
    $("exactCompare").hidden = !cmp;
    $("exactCompare").textContent = cmp;
  }
  updateButtons();
}

// ---------- solving ----------
function readNumber(id, { min, max, dflt, integer = true }) {
  const raw = $(id).value.trim();
  if (raw === "") return dflt;
  let v = Number(raw);
  if (Number.isNaN(v)) return dflt;
  if (integer) v = Math.floor(v);
  return Math.min(max, Math.max(min, v));
}

function solve() {
  if (!state.doc || !state.engineReady || state.running) return;
  if (hasLatency(state.doc)) {
    // the engine does not enforce the capacity when the fleet cannot carry the load, so say it here, before the run
    const need = minVehicles(state.doc), have = state.doc.vehicleTypes[0][0];
    if (need && have < need) {
      const text = `The total demand needs at least ${need} vehicles of capacity ${fmt(state.doc.capacity[0][0])}, and the fleet has ${have}. Raise the number of vehicles or the capacity.`;
      setStatus(text, true);
      announce(text);
      return;
    }
  }
  const seed = readNumber("seed", { min: 0, max: 2 ** 31 - 1, dflt: 1 });
  const timeLimit = readNumber("timeLimit", { min: 1, max: 600, dflt: 10 });
  const maxIterations = readNumber("maxIter", { min: 1, max: 1e12, dflt: null });
  const latency = hasLatency(state.doc);
  const parallel = latency ? 1 : readNumber("parallel", { min: 1, max: maxParallel(navigator.hardwareConcurrency), dflt: 1 });
  $("seed").value = seed;
  $("timeLimit").value = timeLimit;
  if (!latency) $("parallel").value = parallel;

  state.points = [];
  state.result = null;
  state.run = { seed, timeLimit, maxIterations, latency, parallel };
  resetResults();
  setShowUI("heur");
  drawMap($("map"), state.doc, [], state.doc.open);
  drawChartNow(0);
  state.running = true;
  updateButtons();
  setStatus("Starting…");
  announce("Solving started.");
  setState("running");
  count("solve-variants");
  if (state.run.latency) { startLatency(seed, timeLimit, maxIterations); return; }
  // parallel runs: run i has seed + i; the aggregator (pool.js) turns the messages of all runs into one stream
  state.runId += 1;
  state.agg = new Aggregator(parallel);
  for (let i = 0; i < parallel; i++) {
    const w = state.workers[i] || startWorker(i);
    w.postMessage({ type: "solve", id: state.runId, doc: state.doc, seed: seedFor(seed, i), timeLimit, maxIterations });
  }
}

// ---------- latency engine (GRASP + RVND of the LLRP repository) ----------
// It reports its result when a run ends, so there is no live progress: the page shows the elapsed time, and "Stop"
// ends the worker and drops the run (a new worker is made for the next one).
function startLatency(seed, timeLimit, maxIterations) {
  if (!state.lworker) {
    const w = new Worker("assets/latency-worker.js", { type: "module" });
    w.onmessage = (ev) => onLatency(ev.data);
    w.onerror = (ev) => {
      ev.preventDefault();
      endLatency("The latency engine could not be started. Your browser may not support WebAssembly in workers.", true);
    };
    state.lworker = w;
  }
  const t0 = performance.now();
  clearInterval(state.ticker);
  state.ticker = setInterval(() => {
    const e = (performance.now() - t0) / 1000;
    setStatus(`Solving… ${sec(e)} of at most ${timeLimit} s. The latency engine shows its result when the run ends.`);
  }, 250);
  state.lworker.postMessage({ type: "solve", doc: state.doc, seed, timeLimit, maxIterations });
}

function onLatency(msg) {
  if (msg.type === "done") {
    clearInterval(state.ticker);
    state.points = msg.trace.map((p) => ({ t: p.t, cost: p.cost }));
    onProgress(msg, true);
    finish(msg);
  } else if (msg.type === "error") {
    endLatency(msg.message, true);
  }
}

function endLatency(text, error = false) {
  clearInterval(state.ticker);
  if (state.lworker) { state.lworker.terminate(); state.lworker = null; }
  state.running = false;
  setStatus(text, error);
  announce(text);
  setState(error ? "error" : "idle");
  updateButtons();
}

function download() {
  const { doc, result, run } = state;
  if (!result) return;
  const payload = {
    instance: { id: doc.id, name: doc.name, variant: doc.variant, customers: doc.nc, ...(doc.ns ? { pickupAndDeliveryRequests: doc.ns } : {}), depots: doc.nd, rounding: doc.rounding, scale: doc.scale,
                openRoutes: !!doc.open, ...(hasLatency(doc) ? { latencyProblem: true, maximumVehiclesInInstance: doc.vehicleTypes[0][0], capacity: doc.capacity[0][0] } : {}), fewerVehiclesFirst: !!doc.fleetFirst, ...(doc.maxVehicles ? { maximumVehicles: doc.maxVehicles } : {}) },
    fewerVehiclesFirstNote: doc.fleetFirst ? `Fewer vehicles first: every vehicle used was given an extra fixed cost of ${doc.fleetM} (solver units), larger than the cost of serving each customer on its own route, so the number of vehicles is minimised first and the distance second. 'objectiveWithVehicleCost' includes that extra cost; 'objective' does not.` : undefined,
    openRoutesNote: doc.open && !hasLatency(doc) ? "Open routes: the distance and duration from every customer back to the depot are 0, so a route ends at its last customer." : undefined,
    engine: hasLatency(doc) ? LATENCY_ENGINE : $("engineNote").dataset.engine || "PyVRP 0.14.1 (iterated local search), WebAssembly",
    seed: run.seed, timeLimitSeconds: run.timeLimit, maxIterations: run.maxIterations,
    ...(run.parallel > 1 ? { parallelRuns: run.parallel, bestRunSeed: run.final ? run.final.bestSeed : undefined,
                             parallelNote: `${run.parallel} runs with seeds ${run.seed}..${seedFor(run.seed, run.parallel - 1)} at the same time, one worker each; the result is the best of them. 'iterations' is the total over all runs, 'maxIterations' applies to each run.` } : {}),
    iterations: run.final ? run.final.iterations : result.iterations,
    elapsedSeconds: run.final ? +run.final.elapsed.toFixed(3) : null,
    objective: shown(result.cost, doc), objectiveInUnits: result.cost !== null ? shown(result.cost, doc) / doc.scale : null,
    objectiveWithVehicleCost: doc.fleetFirst ? result.cost : undefined,
    distance: result.distance,
    ...(hasLatency(doc) ? (() => {
      const lat = latencyOfRoutes(doc, result.routes);
      return { latency: { total: lat.total, routes: lat.routes.map((r) => ({ latency: r.latency, endTime: r.end, arrivalTimes: r.arrivals })),
                          note: "Latency is the sum of the arrival times at the customers; a vehicle leaves at time 0 and drives at speed 1 along straight lines (unrounded distances); the way back does not count. 'objective' and 'distance' are these values times 'scale', rounded; the values in 'latency' are not rounded." } };
    })() : {}),
    ...(hasPrizes(doc) ? { optionalCustomers: { notVisited: notVisited(doc, result.routes), prizesNotCollected: uncollected(doc, result.routes).prize,
                                                note: "The objective is the distance plus the prizes of the customers that are not visited (in solver units)." } } : {}),
    ...(hasGroups(doc) ? { customerGroups: { groups: doc.groups.length, groupsServed: groupsServed(doc, result.routes).served,
                                             note: "Exactly one customer of every group is visited." } } : {}),
    note: "Costs are integers in the instance's solver units; divide by 'scale' for the usual units. 'customers' are numbered 1..n in instance order; with pickup-and-delivery requests, P3 is the pickup and D3 the delivery of request 3.",
    routes: result.routes.map((r) => ({ vehicleType: r.vehicleType + 1, customers: r.visits.map((c) => (c >= 0 && c < doc.nc ? c + 1 : visitLabel(doc, c))) })),
  };
  count("download-variants");
  const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }));
  const a = el("a", { href: url, download: `${doc.id}${doc.open && !hasLatency(doc) ? "-open" : ""}${doc.fleetFirst ? "-fleet" : ""}${doc.maxVehicles ? `-max${doc.maxVehicles}` : ""}-seed${run.seed}${run.parallel > 1 ? `-par${run.parallel}` : ""}.json` });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---------- exact solution (HiGHS) ----------
const gapText = (g) => (g === null || g === undefined ? "–" : (100 * g).toFixed(g < 0.001 && g > 0 ? 3 : 2) + " %");
const statusText = { optimal: "Optimal", "time limit": "Time limit", infeasible: "No solution exists", stopped: "Stopped" };

function resetExact() {
  const X = state.exact, doc = state.doc;
  X.last = X.best = X.final = null;
  for (const id of ["xCost", "xLb", "xGap", "xStatus", "xNodes", "xTime"]) $(id).textContent = "–";
  $("exactStatus").textContent = "";
  $("exactCompare").hidden = true;
  $("showSeg").hidden = true;
  $("exactStatus").classList.remove("err");
  setShowUI("heur");
  const chk = doc ? checkExact(doc) : { ok: false, reason: "" };
  $("exactPanel").hidden = !doc;
  $("exactBlock").hidden = chk.ok;
  $("exactBlock").textContent = chk.ok ? "" : "The exact model is not available for this instance. " + chk.reason;
  $("exactBody").hidden = !chk.ok;
}

function setShowUI(which) {
  state.exact.show = which;
  document.querySelectorAll("#showSeg button").forEach((b) => { const on = b.dataset.show === which; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); });
}

function showMapOf(which) {
  const X = state.exact, { doc } = state;
  setShowUI(which);
  if (which === "exact" && X.best) { drawMap($("map"), doc, X.best.routes, doc.open); renderRoutes({ routes: X.best.routes }, false); }
  else if (state.result) { renderRoutes(state.result); }
  else { drawMap($("map"), doc, [], doc.open); $("routesBox").hidden = true; }
}

function showExactFigures(p, final) {
  const { doc } = state, X = state.exact;
  const best = X.best ? X.best.cost : null;
  const ub = best !== null ? best : (p && isFinite(p.ub) ? p.ub : null);
  const lb = p && p.lb !== null && isFinite(p.lb) ? p.lb : null;
  $("xCost").textContent = ub === null ? "–" : scaled(ub, doc.scale);
  $("xLb").textContent = lb === null ? "–" : scaled(lb, doc.scale);
  $("xGap").textContent = ub !== null && lb !== null && ub > 0 ? gapText(Math.max(0, (ub - lb) / ub)) : "–";
  $("xNodes").textContent = p && p.nodes !== undefined ? fmt(p.nodes) : "–";
  $("xTime").textContent = p && p.seconds !== undefined ? sec(p.seconds) : "–";
  if (!final) $("xStatus").textContent = "Running";
}

function compareText(final) {
  const { doc } = state, heur = state.result && state.result.feasible ? state.result.cost : null;
  if (heur === null || !final.routes) return "";
  const f = (v) => scaled(v, doc.scale);
  if (final.proven) {
    const g = (heur - final.cost) / final.cost;
    return heur <= final.cost
      ? `PyVRP found ${f(heur)}; the optimum is ${f(final.cost)}. PyVRP's solution is optimal.`
      : `PyVRP found ${f(heur)}; the optimum is ${f(final.cost)}. PyVRP is ${(100 * g).toFixed(2)} % above the optimum.`;
  }
  const lb = final.lb;
  return lb ? `PyVRP found ${f(heur)}. The lower bound is ${f(lb)}, so PyVRP is at most ${(100 * Math.max(0, (heur - lb) / lb)).toFixed(2)} % above the optimum.` : "";
}

function startExactWorker() {
  const w = new Worker("assets/exact-worker.js", { type: "module" });
  w.onmessage = (ev) => onExactMsg(ev.data);
  w.onerror = (ev) => {
    ev.preventDefault();
    endExact("The exact solver could not be started. Your browser may not support WebAssembly in workers.", true);
  };
  state.exact.worker = w;
}

function runExact() {
  const X = state.exact, { doc } = state;
  if (!doc || X.running || state.running || !checkExact(doc).ok) return;
  const seconds = readNumber("exactTime", { min: 1, max: 600, dflt: 60 });
  $("exactTime").value = seconds;
  const r = state.result;
  const start = $("exactStart").checked && r && r.feasible && r.routes.length ? r.routes : null;
  resetExact();
  X.running = true;
  X.t0 = performance.now();
  $("exactStatus").textContent = "Loading the solver…";
  updateButtons();
  count("exact-variants");
  if (!X.worker) startExactWorker();
  X.worker.postMessage({ type: "solve", doc, seconds, start });
}

function onExactMsg(msg) {
  const X = state.exact, { doc } = state;
  if (msg.type === "started") {
    $("exactStatus").textContent = "Solving…";
  } else if (msg.type === "progress") {
    X.last = msg;
    showExactFigures(msg, false);
    $("exactStatus").textContent = `Solving… ${sec(msg.seconds)} · ${fmt(msg.nodes)} nodes`;
  } else if (msg.type === "incumbent") {
    if (!X.best || msg.cost < X.best.cost) {
      X.best = { routes: msg.routes, cost: msg.cost };
      $("showSeg").hidden = false;
      showExactFigures(X.last, false);
    }
  } else if (msg.type === "done") {
    X.running = false;
    X.final = msg;
    if (msg.routes) X.best = { routes: msg.routes, cost: msg.cost };
    showExactFigures({ lb: msg.lb, ub: msg.cost === null ? Infinity : msg.cost, nodes: msg.nodes, seconds: msg.seconds }, true);
    $("xStatus").textContent = statusText[msg.status] || msg.status;
    if (msg.proven) $("xGap").textContent = "0 %";
    const text = msg.proven ? `Optimal objective ${scaled(msg.cost, doc.scale)}, proven in ${sec(msg.seconds)}.`
      : msg.status === "infeasible" ? "No solution exists with the given vehicles, capacity and time windows."
      : msg.routes ? `Time limit reached. Best objective ${scaled(msg.cost, doc.scale)}, lower bound ${scaled(msg.lb, doc.scale)}, gap ${gapText(msg.gap)}.`
      : "Time limit reached without a feasible solution.";
    $("exactStatus").textContent = text;
    announce(text);
    const cmp = compareText(msg);
    $("exactCompare").hidden = !cmp;
    $("exactCompare").textContent = cmp;
    $("showSeg").hidden = !X.best;
    if (X.best) showMapOf("exact");
    updateButtons();
  } else if (msg.type === "error") {
    endExact(msg.message, true);
  }
}

// The worker is ended: after "Stop" (it cannot be interrupted any other way), or after an error.
function endExact(text, error = false, stopped = false) {
  const X = state.exact, { doc } = state;
  if (X.worker) { X.worker.terminate(); X.worker = null; }
  X.running = false;
  const last = X.last;
  if (stopped) {
    $("xStatus").textContent = "Stopped";
    if (last) $("xTime").textContent = sec((performance.now() - X.t0) / 1000);
    const lb = last && isFinite(last.lb) ? last.lb : null;
    $("exactStatus").textContent = X.best ? `Stopped. Best objective ${scaled(X.best.cost, doc.scale)}${lb !== null ? `, lower bound ${scaled(lb, doc.scale)}` : ""}.` : "Stopped.";
    $("showSeg").hidden = !X.best;
    if (X.best) showMapOf("exact");
  } else {
    $("exactStatus").textContent = text;
    $("exactStatus").classList.toggle("err", error);
    $("xStatus").textContent = "Error";
  }
  updateButtons();
}

function downloadLP() {
  const { doc, matrices } = state;
  if (!checkExact(doc).ok) return;
  const lp = writeLP(buildModel(doc, matrices));
  count("model-variants");
  const url = URL.createObjectURL(new Blob([lp], { type: "text/plain" }));
  const a = el("a", { href: url, download: `${doc.id}${doc.open ? "-open" : ""}-model.lp` });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---------- start ----------
count(location.pathname, true);
initInstanceSource();
$("solveBtn").addEventListener("click", solve);
$("stopBtn").addEventListener("click", () => {
  if (!state.running) return;
  if (state.run && state.run.latency) endLatency("Stopped. The latency engine returns its result only when a run ends, so this run's result is dropped. Use a shorter time limit or an iteration limit to get a result sooner.");
  else stopWorkers();
});
$("dlBtn").addEventListener("click", download);
$("exactBtn").addEventListener("click", runExact);
$("exactStop").addEventListener("click", () => { if (state.exact.running) endExact("", false, true); });
$("lpBtn").addEventListener("click", downloadLP);
document.querySelectorAll("#showSeg button").forEach((b) => b.addEventListener("click", () => showMapOf(b.dataset.show)));
{ // the largest useful number of parallel runs is one per processor core
  const top = maxParallel(navigator.hardwareConcurrency);
  $("parallel").max = top;
  $("parallelNote").textContent = `Runs the search from several seeds at the same time, one worker with its own engine each, and shows the best result (seeds 1, 2, … for seed 1). Your browser reports ${navigator.hardwareConcurrency || "an unknown number of"} processor threads; ${top === 1 ? "only one run is offered" : `up to ${top} runs are offered`}.`;
}
updateButtons();
startWorker();
initExamples();
