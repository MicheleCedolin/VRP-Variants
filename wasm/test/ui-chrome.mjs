// End-to-end test of the browser app in headless Chrome (puppeteer-core).
//   node ui-chrome.mjs <site dir> <expected.json> <out dir>
// <site dir> is the app as deployed (index.html, assets/, examples/, assets/engine/vrp_engine.*).
// <expected.json> comes from scripts/ci_app_parity.sh (costs the native engine gives at fixed seed and
// iteration count); the page must reproduce them when it solves with the same limits.
// Writes <out dir>/ui-report.json and screenshots; exit status 1 on any failure.
import http from "node:http";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import puppeteer from "puppeteer-core";

const [siteDir, expectedPath, outDir] = process.argv.slice(2);
const expected = JSON.parse(await readFile(expectedPath, "utf8"));
const index = JSON.parse(await readFile(path.join(siteDir, "examples/index.json"), "utf8"));
await mkdir(outDir, { recursive: true });

const types = { ".html": "text/html", ".mjs": "text/javascript", ".js": "text/javascript", ".css": "text/css",
  ".wasm": "application/wasm", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2",
  ".woff": "font/woff", ".ttf": "font/ttf", ".txt": "text/plain", ".webmanifest": "application/manifest+json" };
const root = path.resolve(siteDir);
const server = http.createServer(async (req, res) => {
  let rel = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (rel.endsWith("/")) rel += "index.html";  // like GitHub Pages: a directory address serves its index page
  const file = path.join(root, rel);
  if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
  try {
    const body = await readFile(file);
    res.writeHead(200, { "content-type": types[path.extname(file)] ?? "application/octet-stream" });
    res.end(body);
  } catch { res.writeHead(404).end(); }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}/`;

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome",
  headless: true,
  args: ["--no-sandbox", "--disable-gpu"],
});

const report = { cases: [], problems: [], console: [], abortedOnPurpose: [] };
// numbers as the page shows them: whole numbers, or one decimal for scale 10, two for scale 1000
const wantFmt = (v, scale) => {
  const d = scale >= 1000 ? 2 : 1;
  return scale > 1 ? (v / scale).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }) : v.toLocaleString("en-US");
};
const fail = (msg) => { report.problems.push(msg); console.log("FAIL", msg); };
let lastStep = "start";
const ok = (msg) => { lastStep = msg.slice(0, 70); console.log("OK  ", msg); };
// A request that the browser cancels because the test itself leaves the page or ends a worker is not a failed load. The
// window is opened by leaving() right before such an action; a cancelled request outside it is still a failure, and
// every one inside it is listed in the report.
let leaveUntil = 0, lastLeave = 0;
const leaving = (ms = 3000) => { lastLeave = Date.now(); leaveUntil = lastLeave + ms; };

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 1500 });
  page.on("console", (m) => { report.console.push(`${m.type()}: ${m.text()}`); if (m.type() === "error") fail("console error: " + m.text()); });
  page.on("pageerror", (e) => fail("page error: " + e.message));
  page.on("request", (r) => { if (!r.url().startsWith(base) && !r.url().startsWith("data:") && !r.url().startsWith("blob:")) fail("request to another host: " + r.url()); });
  page.on("requestfailed", (r) => {
    const err = r.failure()?.errorText ?? "";
    const info = `${r.url()} ${err} (${r.resourceType()}; ${lastLeave ? Date.now() - lastLeave : "no"} ms after the test last left a page or stopped a run; last step: "${lastStep}")`;
    if (err === "net::ERR_ABORTED" && Date.now() < leaveUntil) { report.abortedOnPurpose.push(info); console.log("NOTE cancelled on purpose:", info); return; }
    fail("request failed: " + info);
  });
  page.on("response", (r) => { if (r.status() >= 400) fail(`HTTP ${r.status()} ${r.url()}`); });

  leaving();

  await page.goto(base + "index.html");
  await page.waitForFunction("document.body.dataset.state === 'idle' && !document.getElementById('solveBtn').disabled",
                             { timeout: 60000 });
  ok("page loaded, engine ready, first example selected");

  const text = (sel) => page.$eval(sel, (e) => e.textContent.trim());
  const setVal = (sel, v) => page.$eval(sel, (e, val) => { e.value = val; }, String(v));
  const finish = (ms = 180000) => page.waitForFunction(
    "['done','infeasible','error'].includes(document.body.dataset.state)", { timeout: ms });

  // ---- 1. every bundled example, iteration-limited: must equal the native engine
  const cards = await page.$$(".card");
  if (cards.length !== index.length) fail(`${cards.length} example cards, expected ${index.length}`);
  for (let i = 0; i < index.length; i++) {
    const ex = index[i];
    if (ex.truncated) continue;   // small sub-instances for the exact solver: see ui-exact.mjs
    if (ex.variant === "Latency (CCVRP)") continue;   // another engine, see 1L
    const exp = expected[ex.id];
    if (!exp) { fail(`no expected result for ${ex.id}`); continue; }
    await cards[i].click();
    await page.waitForFunction(`document.querySelectorAll('.card')[${i}].getAttribute('aria-checked') === 'true'`, { timeout: 10000 });
    await page.waitForFunction("!document.getElementById('instInfo').hidden && document.getElementById('solveBtn').disabled === false");
    await setVal("#seed", exp.seed);
    await setVal("#timeLimit", 120);
    await setVal("#maxIter", exp.iters);
    const t0 = Date.now();
    await page.click("#solveBtn");
    await finish();
    const secs = (Date.now() - t0) / 1000;

    const got = {
      state: await page.evaluate(() => document.body.dataset.state),
      cost: await text("#fCost"), routes: await text("#fRoutes"), iters: await text("#fIter"),
      gap: await text("#fGap"),
      tableRows: await page.$$eval("#routesTable tbody tr", (r) => r.length),
      polylines: await page.$$eval("#map polyline", (p) => p.length),
      status: await text("#status"),
    };
    const scale = ex.scale ?? 1;
    const wantCost = wantFmt(exp.cost, scale);
    const problems = [];
    if (got.state !== "done") problems.push("state " + got.state);
    if (got.cost !== wantCost) problems.push(`objective ${got.cost} != ${wantCost}`);
    if (got.routes !== String(exp.routes)) problems.push(`routes ${got.routes} != ${exp.routes}`);
    if (got.iters !== exp.iters.toLocaleString("en-US")) problems.push(`iterations ${got.iters} != ${exp.iters}`);
    if (got.tableRows !== exp.routes) problems.push(`${got.tableRows} table rows`);
    if (got.polylines !== exp.routes) problems.push(`${got.polylines} map routes`);
    if (ex.bks && !/%$/.test(got.gap)) problems.push(`gap "${got.gap}"`);
    report.cases.push({ id: ex.id, seconds: +secs.toFixed(2), ...got, problems });
    if (problems.length) fail(`${ex.id}: ${problems.join("; ")}`);
    else ok(`${ex.id}: objective ${got.cost}, ${got.routes} routes, ${got.iters} iterations in ${secs.toFixed(1)} s (equals native)`);
    await page.screenshot({ path: path.join(outDir, `ui-${ex.id}.png`) });
  }

  // ---- 1b. open routes (tick box): objective equals the native engine with zero return distances;
  //         the map draws no return leg; for a plain CVRP the objective is the sum of the open route lengths
  // (the first example, not the one left from before: the last one does not offer open routes)
  await (await page.$$(".card"))[0].click();
  await page.waitForFunction("document.querySelectorAll('.card')[0].getAttribute('aria-checked') === 'true' && !document.getElementById('solveBtn').disabled", { timeout: 10000 });
  await page.$eval("#openRoutes", (e) => { if (!e.checked) e.click(); });
  await page.waitForFunction("/open routes/.test(document.getElementById('instInfo').textContent)", { timeout: 5000 });
  for (let i = 0; i < index.length; i++) {
    const ex = index[i];
    if (ex.truncated) continue;   // small sub-instances for the exact solver: see ui-exact.mjs
    const exp = expected[ex.id + ":open"];
    await (await page.$$(".card"))[i].click();
    await page.waitForFunction(`document.querySelectorAll('.card')[${i}].getAttribute('aria-checked') === 'true' && document.getElementById('solveBtn').disabled === false`, { timeout: 10000 });
    if (!exp) {
      // no expected result: the option must not be offered (several trips per vehicle: box disabled, unticked, note shown)
      const pr = [];
      if (!(await page.$eval("#openRoutes", (e) => e.disabled))) pr.push("open-routes box not disabled");
      if (!(await page.$eval("#openNote", (e) => !e.hidden))) pr.push("note missing");
      if (await page.$eval("#openRoutes", (e) => e.checked)) pr.push("box still ticked");
      report.cases.push({ id: ex.id + " [open]", problems: pr });
      if (pr.length) fail(`${ex.id} [open]: no expected open-route result and ${pr.join("; ")}`);
      else ok(`${ex.id} [open]: option not offered (box disabled, note shown)`);
      continue;
    }
    // an example before this one that does not offer the option clears the tick, so tick again
    if (!(await page.$eval("#openRoutes", (e) => e.checked))) {
      await page.click("#openRoutes");
      await page.waitForFunction("/open routes/.test(document.getElementById('instInfo').textContent)", { timeout: 5000 });
    }
    const info = await text("#instInfo");
    const infoProblems = [];
    if (!/open routes/.test(info)) infoProblems.push("open routes tag missing");
    if (!/do not apply to open routes/.test(info)) infoProblems.push("best-known note missing");
    await setVal("#seed", exp.seed);
    await setVal("#maxIter", exp.iters);
    await page.click("#solveBtn");
    await finish();
    const scale = ex.scale ?? 1;
    const wantCost = wantFmt(exp.cost, scale);
    const rows = await page.$$eval("#routesTable tbody tr", (r) => r.map((x) => [...x.cells].map((c) => c.textContent)));
    const custCol = ex.vehicleTypes > 1 ? 2 : 1;
    const pts = await page.$$eval("#map polyline", (p) => p.map((e) => e.getAttribute("points").trim().split(/\s+/).length));
    const got = { cost: await text("#fCost"), routes: await text("#fRoutes"), gap: await text("#fGap"), state: await page.evaluate(() => document.body.dataset.state) };
    const problems = [...infoProblems];
    if (got.state !== "done") problems.push("state " + got.state);
    if (got.cost !== wantCost) problems.push(`objective ${got.cost} != ${wantCost}`);
    if (got.routes !== String(exp.routes)) problems.push(`routes ${got.routes} != ${exp.routes}`);
    if (got.gap !== "–") problems.push(`gap shown with open routes: ${got.gap}`);
    if (rows.length !== pts.length || rows.some((r, k) => Number(r[custCol]) + 1 !== pts[k])) problems.push("map routes do not end at the last customer");
    if (ex.id === "X-n101-k25") {
      const total = rows.reduce((a, r) => a + Number(r[custCol + 2].replace(/,/g, "")), 0);
      if (String(total) !== got.cost.replace(/,/g, "")) problems.push(`sum of route lengths ${total} != objective ${got.cost}`);
    }
    report.cases.push({ id: ex.id + " [open]", ...got, problems });
    if (problems.length) fail(`${ex.id} [open]: ${problems.join("; ")}`);
    else ok(`${ex.id} [open]: objective ${got.cost}, ${got.routes} routes (equals native, no return leg drawn)`);
    if (ex.id === "RC208") await page.screenshot({ path: path.join(outDir, "ui-RC208-open.png") });
  }
  await page.$eval("#openRoutes", (e) => { if (e.checked) e.click(); });
  await setVal("#maxIter", "");

  // ---- 1c. fewer vehicles first (tick box), closed and open: the page shows the objective without the extra
  //          vehicle cost, so objective and distance equal the native engine's distance; the mixed fleet with
  //          fixed vehicle costs does not offer the option (box disabled, note shown)
  for (const combo of ["fleet", "open+fleet"]) {
    const keySuffix = combo === "fleet" ? ":fleet" : ":open:fleet";
    await (await page.$$(".card"))[0].click();
    await page.waitForFunction("document.querySelectorAll('.card')[0].getAttribute('aria-checked') === 'true' && !document.getElementById('solveBtn').disabled", { timeout: 10000 });
    if (combo === "open+fleet") await page.click("#openRoutes");
    if (!(await page.$eval("#fleetFirst", (e) => e.checked))) await page.click("#fleetFirst");
    for (let i = 0; i < index.length; i++) {
      const ex = index[i];
      if (ex.truncated) continue;   // small sub-instances for the exact solver: see ui-exact.mjs
      const exp = expected[ex.id + keySuffix];
      await (await page.$$(".card"))[i].click();
      await page.waitForFunction(`document.querySelectorAll('.card')[${i}].getAttribute('aria-checked') === 'true' && document.getElementById('solveBtn').disabled === false`, { timeout: 10000 });
      const disabled = await page.$eval("#fleetFirst", (e) => e.disabled);
      const noteShown = await page.$eval("#fleetNote", (e) => !e.hidden);
      if (!exp) {
        const pr = [];
        if (!disabled) pr.push("fewer-vehicles box not disabled");
        if (!noteShown) pr.push("note missing");
        if (await page.$eval("#fleetFirst", (e) => e.checked)) pr.push("box still ticked");
        report.cases.push({ id: `${ex.id} [${combo}]`, problems: pr });
        if (pr.length) fail(`${ex.id} [${combo}]: ${pr.join("; ")}`);
        else ok(`${ex.id} [${combo}]: option not offered for fixed vehicle costs (box disabled, note shown)`);
        continue;
      }
      // an example without the option (the mixed fleet) clears the tick, so tick again for the next one
      if (!(await page.$eval("#fleetFirst", (e) => e.checked)) && !(await page.$eval("#fleetFirst", (e) => e.disabled))) {
        await page.click("#fleetFirst");
        await page.waitForFunction("/fewer vehicles first/.test(document.getElementById('instInfo').textContent)", { timeout: 5000 });
      }
      const info = await text("#instInfo");
      const infoProblems = [];
      if (!/fewer vehicles first/.test(info)) infoProblems.push("tag missing");
      if (disabled || noteShown) infoProblems.push("box disabled or note shown");
      await setVal("#seed", exp.seed);
      await setVal("#maxIter", exp.iters);
      await page.click("#solveBtn");
      await finish();
      const scale = ex.scale ?? 1;
      const wantCost = wantFmt(exp.distance, scale);
      const got = { cost: await text("#fCost"), dist: await text("#fDist"), routes: await text("#fRoutes"), gap: await text("#fGap"),
                    state: await page.evaluate(() => document.body.dataset.state), chartNote: await page.$eval("#chartNote", (e) => !e.hidden) };
      const rows = await page.$$eval("#routesTable tbody tr", (r) => r.map((x) => [...x.cells].map((c) => c.textContent)));
      const custCol = ex.vehicleTypes > 1 ? 2 : 1;
      const pts = await page.$$eval("#map polyline", (p) => p.map((e) => e.getAttribute("points").trim().split(/\s+/).length));
      const problems = [...infoProblems];
      if (got.state !== "done") problems.push("state " + got.state);
      if (got.cost !== wantCost) problems.push(`objective ${got.cost} != ${wantCost}`);
      if (got.dist !== wantCost) problems.push(`distance ${got.dist} != ${wantCost}`);
      if (got.routes !== String(exp.routes)) problems.push(`routes ${got.routes} != ${exp.routes}`);
      if (got.gap !== "–") problems.push(`gap shown: ${got.gap}`);
      if (!got.chartNote) problems.push("chart note missing");
      if (rows.length !== pts.length) problems.push("map routes != table rows");
      if (combo === "open+fleet" && rows.some((r, k) => Number(r[custCol]) + 1 !== pts[k])) problems.push("map routes do not end at the last customer");
      report.cases.push({ id: `${ex.id} [${combo}]`, ...got, problems });
      if (problems.length) fail(`${ex.id} [${combo}]: ${problems.join("; ")}`);
      else ok(`${ex.id} [${combo}]: objective ${got.cost}, ${got.routes} routes (equals native)`);
      if (ex.id === "RC208" && combo === "fleet") await page.screenshot({ path: path.join(outDir, "ui-RC208-fleet.png") });
    }
    await (await page.$$(".card"))[0].click();
    await page.waitForFunction("document.querySelectorAll('.card')[0].getAttribute('aria-checked') === 'true' && !document.getElementById('solveBtn').disabled", { timeout: 10000 });
    // untick what is ticked (the last example does not offer the options, which clears the ticks)
    await page.$eval("#fleetFirst", (e) => { if (e.checked) e.click(); });
    if (combo === "open+fleet") await page.$eval("#openRoutes", (e) => { if (e.checked) e.click(); });
  }
  await setVal("#maxIter", "");

  // ---- 1L. latency problem (sum of arrival times; the GRASP + RVND engine of wasm/latency): the example CMT1 with a fixed seed
  //          and iteration limit reaches the proved optimum 2230.35 or comes within 0.1 % of it (see latency.test.mjs), the
  //          table of routes has a latency column that sums to the objective, the options of the other problems are not
  //          offered, Stop drops the run, the downloaded file carries the arrival times, and a user table works with a
  //          fleet size (and is refused without one)
  {
    const problems = [];
    const li = index.findIndex((e) => e.id === "CMT1-latency");
    if (li < 0) fail("CMT1-latency is not among the examples");
    else {
      await (await page.$$(".card"))[li].click();
      await page.waitForFunction(`document.querySelectorAll('.card')[${li}].getAttribute('aria-checked') === 'true' && !document.getElementById('solveBtn').disabled`, { timeout: 10000 });
      const info = await text("#instInfo");
      if (!/sum of the arrival times/.test(info)) problems.push("explanation missing");
      if (!/Best known objective: 2,230\.35/.test(info)) problems.push("best-known value missing");
      if ((await text("#fCostLabel")) !== "Total latency") problems.push("objective label");
      if (await page.$eval("#latencyNote", (e) => e.hidden)) problems.push("engine note hidden");
      for (const id of ["openRoutes", "fleetFirst", "exactBtn"]) if (!(await page.$eval("#" + id, (e) => e.disabled))) problems.push(`${id} offered`);
      if (!/latency/.test(await text("#exactBlock"))) problems.push("exact model: no explanation");
      await setVal("#seed", 1);
      await setVal("#timeLimit", 120);
      await setVal("#maxIter", 400);
      await page.click("#solveBtn");
      await finish();
      const got = { state: await page.evaluate(() => document.body.dataset.state), cost: await text("#fCost"), dist: await text("#fDist"), routes: await text("#fRoutes"), iters: await text("#fIter"), gap: await text("#fGap") };
      if (got.state !== "done") problems.push("state " + got.state);
      const total = Number(got.cost.replace(/,/g, ""));
      if (!(Math.abs(total - 2230.35) < 2.3)) problems.push(`total latency ${got.cost} is not within 0.1 % of 2,230.35`);
      if (got.routes !== "5") problems.push(`routes ${got.routes}`);
      if (got.iters !== "400") problems.push(`iterations ${got.iters}`);
      if (!/^-?\d+\.\d\d %$/.test(got.gap)) problems.push(`gap ${got.gap}`);
      const head = await page.$$eval("#routesTable thead th", (h) => h.map((x) => x.textContent));
      const rows = await page.$$eval("#routesTable tbody tr", (r) => r.map((x) => [...x.cells].map((c) => c.textContent)));
      const num = (v) => Number(v.replace(/,/g, ""));
      const col = head.indexOf("Latency");
      if (col < 0) problems.push("no latency column");
      else if (Math.abs(rows.reduce((a, r) => a + num(r[col]), 0) - total) > 0.06) problems.push("route latencies do not sum to the objective");
      const pts = await page.$$eval("#map polyline", (p) => p.map((e) => e.getAttribute("points").trim().split(/\s+/).length));
      if (rows.length !== pts.length || rows.some((r, k) => Number(r[1]) + 1 !== pts[k])) problems.push("map routes do not end at the last customer");
      if (!/Total latency [\d,.]+ with 5 routes/.test(await text("#status"))) problems.push(`status: ${await text("#status")}`);
      // the file: arrival times that add up to the total, valid routes
      await page.evaluate(() => { window.__blobs = []; const o = URL.createObjectURL.bind(URL); URL.createObjectURL = (b) => { window.__blobs.push(b); return o(b); }; });
      await page.click("#dlBtn");
      const file = JSON.parse(await page.evaluate(() => window.__blobs[0].text()));
      const sumArr = file.latency.routes.reduce((a, r) => a + r.arrivalTimes.reduce((x, y) => x + y, 0), 0);
      if (!file.latency || Math.abs(file.latency.total - total) > 0.006 || Math.abs(sumArr - file.latency.total) > 1e-6) problems.push("downloaded latency values");
      if (file.engine !== "GRASP + RVND (LLRP repository, llrp_fast), WebAssembly" || file.instance.latencyProblem !== true) problems.push("downloaded engine/instance fields");
      if (file.routes.flatMap((r) => r.customers).length !== 50) problems.push("downloaded routes do not cover the 50 customers");
      report.cases.push({ id: "latency-example", ...got, problems: [...problems] });
      await page.screenshot({ path: path.join(outDir, "ui-CMT1-latency.png") });

      // Stop drops the run (the engine reports only when a run ends), and the next run works
      await setVal("#maxIter", "");
      await setVal("#timeLimit", 60);
      await page.click("#solveBtn");
      await page.waitForFunction("/Solving/.test(document.getElementById('status').textContent)", { timeout: 20000 });
      const ts = Date.now();
      leaving();
      await page.click("#stopBtn");
      await page.waitForFunction("document.body.dataset.state === 'idle'", { timeout: 5000 });
      if (!/^Stopped/.test(await text("#status"))) problems.push(`stop status: ${await text("#status")}`);
      if ((await text("#fCost")) !== "–" || !(await page.$eval("#dlBtn", (b) => b.disabled))) problems.push("a stopped latency run left a result");
      if (Date.now() - ts > 3000) problems.push("stop took long");
      await setVal("#maxIter", 20);
      await page.click("#solveBtn");
      await finish();
      if ((await page.evaluate(() => document.body.dataset.state)) !== "done") problems.push("run after Stop did not finish");
      if (problems.length) fail("latency-example: " + problems.join("; "));
      else ok(`latency-example: CMT1 total latency ${got.cost} (proved optimum 2,230.35), ${got.routes} routes, latency column adds up, file and Stop checked`);
    }

    // a user table: fleet size required, then solved; capacity 5 forces {10,0 + 20,0} and {0,10 + 0,20}, total latency 60
    const tp = [];
    await page.click('.seg button[data-src="csv"]');
    await setVal("#csvText", ["x,y,demand", "0,0,0", "10,0,2", "20,0,2", "0,10,3", "0,20,2"].join("\n"));
    await setVal("#csvCap", 5);
    await setVal("#csvVeh", "");
    await page.$eval("#csvLatency", (e) => { if (!e.checked) e.click(); });
    await page.click("#csvUse");
    await page.waitForFunction("!document.getElementById('loadMsg').hidden", { timeout: 5000 });
    if (!/fleet size/.test(await text("#loadMsg"))) tp.push(`message: ${await text("#loadMsg")}`);
    await setVal("#csvVeh", 2);
    await page.click("#csvUse");
    await page.waitForFunction("/latency/.test(document.getElementById('instInfo').textContent)", { timeout: 5000 });
    const chips = await page.$$eval(".chip", (els) => els.map((e) => e.textContent));
    if (!chips.includes("latency: sum of arrival times")) tp.push(`chips: ${chips.join(", ")}`);
    await setVal("#maxIter", 30);
    await page.click("#solveBtn");
    await finish();
    if ((await text("#fCost")) !== "60.00") tp.push(`total latency ${await text("#fCost")} != 60.00`);
    if ((await text("#fRoutes")) !== "2") tp.push(`routes ${await text("#fRoutes")}`);
    // a fleet that cannot carry the load is reported before the run
    await setVal("#maxVeh", 1);
    await page.$eval("#maxVeh", (e) => e.dispatchEvent(new Event("change", { bubbles: true })));
    await page.click("#solveBtn");
    if (!/at least 2 vehicles/.test(await text("#status"))) tp.push(`status for 1 vehicle: ${await text("#status")}`);
    await setVal("#maxVeh", "");
    await page.$eval("#maxVeh", (e) => e.dispatchEvent(new Event("change", { bubbles: true })));
    await page.$eval("#csvLatency", (e) => { if (e.checked) e.click(); });
    await setVal("#csvVeh", "");
    await setVal("#maxIter", "");
    await page.click('.seg button[data-src="example"]');
    report.cases.push({ id: "latency-table", problems: tp });
    if (tp.length) fail("latency-table: " + tp.join("; "));
    else ok("latency-table: fleet size required, total latency 60.00 in 2 routes, a fleet that cannot carry the load is reported");
  }

  // ---- 2. user table (CSV): feasibility checked from the displayed route table
  await page.click('.seg button[data-src="csv"]');
  await setVal("#csvText", ["x,y,demand", "50,50,0", "60,70,4", "75,60,3", "80,40,5", "65,30,2", "40,20,6", "25,35,4",
    "20,60,3", "30,80,5", "45,75,2", "55,90,4", "85,85,3", "10,10,5"].join("\n"));
  await setVal("#csvCap", 10);
  await setVal("#csvVeh", 6);
  await page.click("#csvUse");
  await page.waitForFunction("!document.getElementById('instInfo').hidden && /12 customers/.test(document.getElementById('instInfo').textContent)", { timeout: 5000 });
  await setVal("#maxIter", 300);
  await page.click("#solveBtn");
  await finish();
  const csvRows = await page.$$eval("#routesTable tbody tr", (rows) => rows.map((r) => [...r.cells].map((c) => c.textContent)));
  const loads = csvRows.map((r) => r[2].split("/").map((s) => Number(s.replace(/,/g, "").trim())));
  const served = csvRows.flatMap((r) => r[r.length - 1].split("→").map((s) => Number(s.trim())));
  const csvProblems = [];
  if (await page.evaluate(() => document.body.dataset.state) !== "done") csvProblems.push("not solved");
  if (loads.some(([l, c]) => l > c)) csvProblems.push("a route exceeds the capacity");
  if (new Set(served).size !== 12 || served.length !== 12) csvProblems.push(`customers served: ${served.length}`);
  report.cases.push({ id: "csv-table", routes: csvRows.length, problems: csvProblems });
  if (csvProblems.length) fail("csv-table: " + csvProblems.join("; "));
  else ok(`csv-table: 12 customers served in ${csvRows.length} routes, capacities respected`);
  await page.screenshot({ path: path.join(outDir, "ui-csv.png") });

  // ---- 2b. maximum number of vehicles: the note, the limit in the instance info, an impossible limit is reported,
  // a feasible one is respected (the table above needs at least 5 vehicles for a total demand of 46 at capacity 10)
  {
    const setChange = (sel, v) => page.$eval(sel, (e, val) => { e.value = val; e.dispatchEvent(new Event("change", { bubbles: true })); }, String(v));
    const problems = [];
    await setChange("#maxVeh", 2);
    const note2 = await text("#maxVehNote");
    if (!/at least 5 vehicles/.test(note2)) problems.push(`note for 2: ${note2}`);
    if (!/at most 2 vehicles/.test(await text("#instInfo"))) problems.push("limit not in the instance info");
    await page.click("#solveBtn");
    await finish();
    if (await page.evaluate(() => document.body.dataset.state) !== "infeasible") problems.push("a limit of 2 vehicles was not reported as infeasible");
    await setChange("#maxVeh", 5);
    await page.click("#solveBtn");
    await finish();
    const st5 = await page.evaluate(() => document.body.dataset.state);
    const rows5 = await page.$$eval("#routesTable tbody tr", (r) => r.length);
    if (st5 === "done" && (rows5 > 5 || rows5 < 5)) problems.push(`limit 5 gave ${rows5} routes`);
    await setChange("#maxVeh", "");
    if (await page.$eval("#maxVehNote", (e) => !e.hidden)) problems.push("note still shown after clearing the limit");
    report.cases.push({ id: "max-vehicles", state5: st5, routes5: rows5, problems });
    if (problems.length) fail("max-vehicles: " + problems.join("; "));
    else ok(`max-vehicles: 2 vehicles reported as impossible, 5 vehicles ${st5 === "done" ? `used ${rows5} routes` : "found no feasible solution in 300 iterations"}, note and instance info follow the box`);
  }

  // a table that cannot be used must leave the page working and say why
  await setVal("#csvText", "x,y,demand\n0,0,0\n1,1,50\n2,2,3");
  await page.click("#csvUse");
  const msg = await text("#loadMsg");
  if (!/exceeds the vehicle capacity/.test(msg)) fail("capacity error message missing: " + msg);
  else ok("oversized demand is rejected with a message");

  // ---- 2c. simultaneous pickup and delivery: a table with a demand and a pickup quantity for every customer, and the
  // rule "deliveries before pickups" unticked; the load on board (delivery out, pickup in) must respect the capacity
  {
    const problems = [];
    await page.click('.seg button[data-src="csv"]');
    await setVal("#csvText", ["x,y,demand,backhaul", "50,50,0,0", "60,70,4,3", "75,60,3,5", "80,40,5,2", "65,30,2,4",
      "40,20,6,1", "25,35,4,4", "20,60,3,2", "30,80,5,5", "45,75,2,3"].join("\n"));
    await setVal("#csvCap", 10);
    await setVal("#csvVeh", 6);
    // ticked (the default): a customer with both quantities is refused with a message that names the box
    await page.$eval("#csvBackhaul", (e) => { if (!e.checked) e.click(); });
    await page.click("#csvUse");
    if (!/Untick the rule/.test(await text("#loadMsg"))) problems.push("no message about the backhaul rule");
    await page.$eval("#csvBackhaul", (e) => { if (e.checked) e.click(); });
    await page.click("#csvUse");
    await page.waitForFunction("!document.getElementById('instInfo').hidden && /9 customers/.test(document.getElementById('instInfo').textContent)", { timeout: 5000 });
    const chips = await page.$$eval(".chip", (els) => els.map((e) => e.textContent));
    if (!chips.includes("simultaneous pickup and delivery")) problems.push(`chips: ${chips.join(", ")}`);
    await setVal("#maxIter", 300);
    await page.click("#solveBtn");
    await finish();
    const rows = await page.$$eval("#routesTable tbody tr", (rs) => rs.map((r) => [...r.cells].map((c) => c.textContent)));
    const loads = rows.map((r) => r[2].split("/").map((x) => Number(x.replace(/,/g, "").trim())));
    const served = rows.flatMap((r) => r[r.length - 1].split("→").map((x) => Number(x.trim())));
    if (await page.evaluate(() => document.body.dataset.state) !== "done") problems.push("not solved");
    if (loads.some(([l, c]) => l > c)) problems.push("a route exceeds the capacity");
    if (new Set(served).size !== 9 || served.length !== 9) problems.push(`customers served: ${served.length}`);
    report.cases.push({ id: "csv-spd", routes: rows.length, problems });
    if (problems.length) fail("csv-spd: " + problems.join("; "));
    else ok(`csv-spd: 9 customers served in ${rows.length} routes, load on board within capacity`);
  }

  // ---- 2d. optional customers with prizes: a table with a prize column. The far customer with a prize of 1 is not
  // worth the trip and is left out; the page must say so, and the objective must be the distance plus that prize
  {
    const problems = [];
    await page.click('.seg button[data-src="csv"]');
    await setVal("#csvText", ["x,y,demand,prize", "50,50,0,0", "55,50,2,100", "50,56,2,100", "45,50,2,100", "50,44,2,100",
      "500,500,2,1", "10,10,2,0"].join("\n"));
    await setVal("#csvCap", 10);
    await setVal("#csvVeh", 3);
    await page.click("#csvUse");
    await page.waitForFunction("!document.getElementById('instInfo').hidden && /6 customers/.test(document.getElementById('instInfo').textContent)", { timeout: 5000 });
    const chips = await page.$$eval(".chip", (els) => els.map((e) => e.textContent));
    if (!chips.includes("optional customers with prizes")) problems.push(`chips: ${chips.join(", ")}`);
    if (!/distance plus the prizes/.test(await text("#instInfo"))) problems.push("objective explanation missing");
    if (!(await page.$eval("#fleetFirst", (e) => e.disabled))) problems.push("fewer-vehicles box not disabled");
    await setVal("#maxIter", 300);
    await page.click("#solveBtn");
    await finish();
    const num = (v) => Number(v.replace(/,/g, ""));
    const objective = num(await text("#fCost")), dist = num(await text("#fDist")), lost = num(await text("#fPrize"));
    const skipped = await text("#fSkipped");
    const rows = await page.$$eval("#routesTable tbody tr", (rs) => rs.map((r) => [...r.cells].map((c) => c.textContent)));
    const served = rows.flatMap((r) => r[r.length - 1].split("→").map((x) => Number(x.trim()))).sort((a, b) => a - b);
    if (await page.evaluate(() => document.body.dataset.state) !== "done") problems.push("not solved");
    if (JSON.stringify(served) !== JSON.stringify([1, 2, 3, 4, 6])) problems.push(`customers served: ${served.join(",")}`);
    if (skipped !== "1 of 6") problems.push(`customers not visited: ${skipped}`);
    if (lost !== 1) problems.push(`prizes not collected: ${lost}`);
    if (objective !== dist + lost) problems.push(`objective ${objective} != distance ${dist} + prizes ${lost}`);
    report.cases.push({ id: "csv-prize", routes: rows.length, objective, dist, lost, problems });
    if (problems.length) fail("csv-prize: " + problems.join("; "));
    else ok(`csv-prize: 5 of 6 customers served, objective ${objective} = distance ${dist} + prize ${lost}`);
  }

  // ---- 2e. several trips per vehicle and release times: a table with a release column, one vehicle that holds one
  // customer at a time, so it has to return to the depot between the customers; the capacity must hold per trip
  {
    const problems = [];
    await page.click('.seg button[data-src="csv"]');
    await setVal("#csvText", ["x,y,demand,release", "0,0,0,0", "10,0,6,0", "0,10,6,0", "-10,0,6,20", "0,-10,6,0"].join("\n"));
    await setVal("#csvCap", 10);
    await setVal("#csvVeh", 1);
    await page.$eval("#csvReload", (e) => { if (!e.checked) e.click(); });
    await page.click("#csvUse");
    await page.waitForFunction("!document.getElementById('instInfo').hidden && /4 customers/.test(document.getElementById('instInfo').textContent)", { timeout: 5000 });
    const chips = await page.$$eval(".chip", (els) => els.map((e) => e.textContent));
    if (!chips.includes("several trips per vehicle") || !chips.includes("release times")) problems.push(`chips: ${chips.join(", ")}`);
    if (!/several trips/.test(await text("#instInfo"))) problems.push("explanation of the trips missing");
    await setVal("#maxIter", 300);
    await page.click("#solveBtn");
    await finish();
    const rows = await page.$$eval("#routesTable tbody tr", (rs) => rs.map((r) => [...r.cells].map((c) => c.textContent)));
    if (await page.evaluate(() => document.body.dataset.state) !== "done") problems.push("not solved");
    if (rows.length !== 1) problems.push(`routes: ${rows.length}`);
    else {
      const stops = rows[0][rows[0].length - 1].split("→").map((x) => x.trim());
      const customers = stops.filter((x) => /^\d+$/.test(x)).map(Number).sort((a, b) => a - b);
      if (JSON.stringify(customers) !== "[1,2,3,4]") problems.push(`customers served: ${customers.join(",")}`);
      if (stops.filter((x) => x === "depot").length !== 3) problems.push(`returns to the depot: ${stops.join(" ")}`);
      if (!/per trip \(4 trips\)/.test(rows[0][rows[0].length - 3])) problems.push(`load cell: ${rows[0][rows[0].length - 3]}`);
      if (!/^6 \/ 10/.test(rows[0][rows[0].length - 3])) problems.push(`load per trip: ${rows[0][rows[0].length - 3]}`);
    }
    await page.$eval("#csvReload", (e) => { if (e.checked) e.click(); });
    report.cases.push({ id: "csv-reload", routes: rows.length, problems });
    if (problems.length) fail("csv-reload: " + problems.join("; "));
    else ok("csv-reload: 4 customers served on one vehicle in 4 trips, load per trip within capacity");
  }

  // ---- 2f. customer groups (GVRP): a table with a group column; exactly one customer of every group is visited (the
  // nearest one), the customer without a group is always visited, and the page reports the groups served
  {
    const problems = [];
    await page.click('.seg button[data-src="csv"]');
    await setVal("#csvText", ["x,y,demand,group", "50,50,0,", "55,50,2,a", "500,500,2,a", "10,10,2,a", "50,56,2,b", "45,500,2,b", "45,50,2,"].join("\n"));
    await setVal("#csvCap", 10);
    await setVal("#csvVeh", 3);
    await page.click("#csvUse");
    await page.waitForFunction("!document.getElementById('instInfo').hidden && /6 customers/.test(document.getElementById('instInfo').textContent)", { timeout: 5000 });
    const chips = await page.$$eval(".chip", (els) => els.map((e) => e.textContent));
    if (!chips.includes("one customer per group")) problems.push(`chips: ${chips.join(", ")}`);
    if (!/exactly one customer of every group/.test(await text("#instInfo"))) problems.push("group explanation missing");
    if (!(await page.$eval("#fleetFirst", (e) => e.disabled))) problems.push("fewer-vehicles box not disabled");
    await setVal("#maxIter", 300);
    await page.click("#solveBtn");
    await finish();
    const num = (v) => Number(v.replace(/,/g, ""));
    const objective = num(await text("#fCost")), dist = num(await text("#fDist"));
    const rows = await page.$$eval("#routesTable tbody tr", (rs) => rs.map((r) => [...r.cells].map((c) => c.textContent)));
    const served = rows.flatMap((r) => r[r.length - 1].split("→").map((x) => Number(x.trim()))).sort((a, b) => a - b);
    if (await page.evaluate(() => document.body.dataset.state) !== "done") problems.push("not solved");
    if (JSON.stringify(served) !== JSON.stringify([1, 4, 6])) problems.push(`customers served: ${served.join(",")}`);
    if (await page.$eval("#fGroupsBox", (e) => e.hidden)) problems.push("groups box hidden");
    if ((await text("#fGroups")) !== "2 of 2") problems.push(`groups served: ${await text("#fGroups")}`);
    if (objective !== dist) problems.push(`objective ${objective} != distance ${dist}`);
    if (!/3 of 6 customers visited \(one per group\)/.test(await text("#status"))) problems.push(`status: ${await text("#status")}`);
    report.cases.push({ id: "csv-group", routes: rows.length, objective, dist, problems });
    if (problems.length) fail("csv-group: " + problems.join("; "));
    else ok(`csv-group: 3 of 6 customers visited (one per group, the nearest), objective ${objective} = distance ${dist}`);
  }

  // ---- 3. stop button: ends quickly, keeps the best solution
  await page.click('.seg button[data-src="example"]');
  await (await page.$$(".card"))[0].click();
  await page.waitForFunction("document.querySelectorAll('.card')[0].getAttribute('aria-checked') === 'true'");
  await setVal("#maxIter", "");
  await setVal("#timeLimit", 60);
  await page.click("#solveBtn");
  await page.waitForFunction("document.getElementById('fIter').textContent !== '–' && document.getElementById('fRoutes').textContent !== '–'", { timeout: 30000 });
  const t1 = Date.now();
  leaving();
  await page.click("#stopBtn");
  await finish(20000);
  const stopSecs = (Date.now() - t1) / 1000;
  const stopStatus = await text("#status");
  if (!/^Stopped/.test(stopStatus)) fail("stop status: " + stopStatus);
  else if (stopSecs > 3) fail(`stop took ${stopSecs.toFixed(1)} s`);
  else ok(`stop button: ${stopStatus} (${stopSecs.toFixed(2)} s)`);
  report.cases.push({ id: "stop", status: stopStatus, seconds: +stopSecs.toFixed(2) });
  const dl = await page.$eval("#dlBtn", (b) => b.disabled);
  if (dl) fail("download button disabled after a solve");

  // ---- 4. privacy page
  leaving();
  const resp = await page.goto(base + "privacy.html");
  const priv = await page.evaluate(() => document.body.innerText);
  if (resp.status() !== 200 || !/GoatCounter/.test(priv) || !/no cookies/i.test(priv)) fail("privacy page missing or incomplete");
  else ok("privacy page served and mentions GoatCounter");

  // ---- 5. Learn page: served, linked from the Solver, every in-page link has a target (the request listener above fails on any other host)
  leaving();
  await page.goto(base + "index.html");
  await page.click('nav a[href="learn.html"]');
  await page.waitForSelector("main.learn h1");
  const learn = await page.evaluate(() => ({
    url: location.pathname,
    h1: document.querySelector("h1").textContent,
    heads: [...document.querySelectorAll("main h2")].map((h) => h.id),
    missing: [...document.querySelectorAll('a[href^="#"]')].filter((a) => !document.getElementById(a.getAttribute("href").slice(1))).map((a) => a.href),
    text: document.body.innerText,
  }));
  if (!/learn\.html$/.test(learn.url) || !/Learn/.test(learn.h1)) fail("Learn page not reached from the Solver: " + learn.url);
  else if (!["variants", "search", "open", "exact", "check", "refs"].every((id) => learn.heads.includes(id))) fail("Learn page sections missing: " + learn.heads.join(","));
  else if (learn.missing.length) fail("Learn page has broken in-page links: " + learn.missing.join(" "));
  else if (!/Wouda, Lan, and Kool|Wouda, N\. A\., Lan, L\., and Kool/.test(learn.text)) fail("Learn page lacks the PyVRP reference");
  else ok("Learn page reached from the Solver; sections and references present");

  // ---- 6. offline: the service worker (scripts/make_sw.py) holds every app file; with the network off the page
  //         still loads, the engine runs and the Learn page opens
  const swSource = await readFile(path.join(siteDir, "sw.js"), "utf8").catch(() => "");
  const wantFiles = swSource ? JSON.parse(/const FILES = (\[[\s\S]*?\]);/.exec(swSource)[1]).length : 0;
  if (!wantFiles) fail("sw.js missing: run scripts/make_sw.py on the site directory first");
  else {
    leaving();
    await page.goto(base + "index.html");
    // engine loaded before the network goes off (a reload would abort a download in flight)
    await page.waitForFunction("document.body.dataset.state === 'idle' && !document.getElementById('solveBtn').disabled", { timeout: 60000 });
    let controlled = false, regState = "";
    for (let t = 0; t < 60 && !controlled; t++) {
      ({ controlled, regState } = await page.evaluate(async () => {
        const r = await navigator.serviceWorker.getRegistration();
        return { controlled: navigator.serviceWorker.controller !== null,
                 regState: r ? `installing=${r.installing?.state} waiting=${r.waiting?.state} active=${r.active?.state}` : "no registration" };
      }));
      if (!controlled) await new Promise((r) => setTimeout(r, 500));
    }
    if (!controlled) throw new Error("the page is not controlled by the service worker: " + regState);
    let cached = 0;
    for (let t = 0; t < 120 && cached !== wantFiles; t++) {
      cached = await page.evaluate(async () => {
        const keys = await caches.keys();
        return keys.length ? (await (await caches.open(keys[0])).keys()).length : 0;
      });
      if (cached !== wantFiles) await new Promise((r) => setTimeout(r, 500));
    }
    if (cached !== wantFiles) fail(`service worker cache holds ${cached} of ${wantFiles} files`);
    else {
      await page.setOfflineMode(true);
      leaving();
      await page.reload();
      await page.waitForFunction("document.body.dataset.state === 'idle' && !document.getElementById('solveBtn').disabled", { timeout: 60000 });
      await setVal("#seed", 1);
      await setVal("#timeLimit", 60);
      await setVal("#maxIter", 300);
      await page.click("#solveBtn");
      await finish(60000);
      const off = {
        state: await page.evaluate(() => document.body.dataset.state),
        rows: await page.$$eval("#routesTable tbody tr", (r) => r.length),
        iters: await text("#fIter"),
      };
      // the exact solver (HiGHS) is cached too: prove the optimum of Solomon's C101, 25 customers, offline
      const cIdx = index.findIndex((e) => e.id === "C101-25");
      await (await page.$$(".card"))[cIdx].click();
      await page.waitForFunction(`document.querySelectorAll('.card')[${cIdx}].getAttribute('aria-checked') === 'true' && !document.getElementById('solveBtn').disabled`, { timeout: 10000 });
      await setVal("#exactTime", 60);
      await page.click("#exactBtn");
      await page.waitForFunction("/^(Optimal|Time limit|No solution|Stopped|Error)/.test(document.getElementById('xStatus').textContent)", { timeout: 60000 });
      off.exact = { status: await text("#xStatus"), cost: await text("#xCost") };
      leaving();
      await page.goto(base + "learn.html");
      const learnOffline = await page.$eval("main.learn h1", (e) => e.textContent).catch(() => "");
      await page.setOfflineMode(false);
      if (off.state !== "done" || !off.rows || off.iters !== "300") fail(`offline solve: ${JSON.stringify(off)}`);
      else if (off.exact.status !== "Optimal" || off.exact.cost !== "191.3") fail(`offline exact solution: ${JSON.stringify(off.exact)}`);
      else if (!/Learn/.test(learnOffline)) fail("Learn page not served offline");
      else ok(`offline: ${wantFiles} files cached; the page loaded and solved (${off.rows} routes, 300 iterations) with the network off; exact solution of C101-25 (191.3); Learn page served`);
    }
  }
} catch (e) {
  fail("test aborted: " + e.message);
  try { await (await browser.pages())[1]?.screenshot({ path: path.join(outDir, "ui-abort.png") }); } catch {}
} finally {
  await writeFile(path.join(outDir, "ui-report.json"), JSON.stringify(report, null, 1));
  await browser.close();
  server.close();
}
console.log(report.problems.length ? `${report.problems.length} problem(s)` : "all UI checks passed");
process.exit(report.problems.length ? 1 : 0);
