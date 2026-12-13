// The exact-solution card in headless Chrome (puppeteer-core).
//   node ui-exact.mjs <site dir> <out dir>
// Checks: the card says why it is unavailable for large instances; the optimum of Solomon's C101, R101 and RC101
// 25-customer problems equals the published one (Kohl et al. 1999: 191.3, 617.1, 461.1); a pickup-and-delivery
// problem is solved; a hard instance stops at the time limit with a lower bound and a gap; Stop ends the run; the
// model file is the one the solver used.
import http from "node:http";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import puppeteer from "puppeteer-core";

const [siteDir, outDir] = process.argv.slice(2);
const index = JSON.parse(await readFile(path.join(siteDir, "examples/index.json"), "utf8"));
await mkdir(outDir, { recursive: true });

const types = { ".html": "text/html", ".mjs": "text/javascript", ".js": "text/javascript", ".css": "text/css",
  ".wasm": "application/wasm", ".json": "application/json", ".svg": "image/svg+xml" };
const root = path.resolve(siteDir);
const server = http.createServer(async (req, res) => {
  let rel = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (rel.endsWith("/")) rel += "index.html";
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

const report = { cases: [], problems: [], console: [] };
const fail = (msg) => { report.problems.push(msg); console.log("FAIL", msg); };
const ok = (msg) => console.log("OK  ", msg);

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 1600 });
  page.on("console", (m) => { report.console.push(`${m.type()}: ${m.text()}`); if (m.type() === "error") fail("console error: " + m.text()); });
  page.on("pageerror", (e) => fail("page error: " + e.message));
  page.on("request", (r) => { if (!r.url().startsWith(base) && !r.url().startsWith("data:") && !r.url().startsWith("blob:")) fail("request to another host: " + r.url()); });
  page.on("requestfailed", (r) => fail("request failed: " + r.url() + " " + r.failure()?.errorText));
  page.on("response", (r) => { if (r.status() >= 400) fail(`HTTP ${r.status()} ${r.url()}`); });

  await page.goto(base + "index.html");
  await page.waitForFunction("document.body.dataset.state === 'idle' && !document.getElementById('solveBtn').disabled", { timeout: 60000 });
  // keep the model file in the page instead of starting a download
  await page.evaluate(() => {
    window.__blobs = [];
    const create = URL.createObjectURL.bind(URL);
    URL.createObjectURL = (b) => { window.__blobs.push(b); return create(b); };
    HTMLAnchorElement.prototype.click = function () { window.__download = this.download; };
  });

  const text = (sel) => page.$eval(sel, (e) => e.textContent.trim());
  const setVal = (sel, v) => page.$eval(sel, (e, val) => { e.value = val; }, String(v));
  const finishHeur = () => page.waitForFunction("['done','infeasible','error'].includes(document.body.dataset.state)", { timeout: 120000 });
  const pick = async (id) => {
    const i = index.findIndex((e) => e.id === id);
    if (i < 0) throw new Error("no example " + id);
    await (await page.$$(".card"))[i].click();
    await page.waitForFunction(`document.querySelectorAll('.card')[${i}].getAttribute('aria-checked') === 'true' && !document.getElementById('solveBtn').disabled`, { timeout: 10000 });
  };
  const exactDone = (ms = 120000) => page.waitForFunction(
    "/^(Optimal|Time limit|No solution|Stopped|Error)/.test(document.getElementById('xStatus').textContent)", { timeout: ms });
  const case_ = (id, problems, detail) => {
    report.cases.push({ id, problems, ...detail });
    if (problems.length) fail(`${id}: ${problems.join("; ")}`); else ok(`${id}: ${detail.summary}`);
  };

  // ---- 1. unavailable for the large examples, with the reason
  for (const [id, re] of [["X-n101-k25", /up to 50 customers; this instance has 100/], ["PR11A", /one depot/], ["X101-FSMFD", /one vehicle type/], ["lc101", /up to 25 requests; this instance has 53/]]) {
    await pick(id);
    const pr = [];
    if (await page.$eval("#exactPanel", (e) => e.hidden)) pr.push("panel hidden");
    if (await page.$eval("#exactBody", (e) => !e.hidden)) pr.push("controls shown");
    const note = await text("#exactBlock");
    if (!re.test(note)) pr.push(`reason: "${note}"`);
    if (!(await page.$eval("#exactBtn", (b) => b.disabled)) && !(await page.$eval("#exactBody", (e) => e.hidden))) pr.push("button enabled");
    case_(`${id} [not offered]`, pr, { summary: "the card explains why the exact model is not available" });
  }

  // ---- 2. Solomon 25-customer problems: the optimum of the literature
  for (const [id, want, vehicles] of [["C101-25", "191.3", 3], ["R101-25", "617.1", 8], ["RC101-25", "461.1", 4]]) {
    await pick(id);
    await setVal("#seed", 1);
    await setVal("#maxIter", 3000);
    await page.click("#solveBtn");
    await finishHeur();
    const heur = { cost: await text("#fCost"), routes: await text("#fRoutes"), gap: await text("#fGap") };
    await setVal("#exactTime", 60);
    await page.click("#exactBtn");
    await exactDone();
    const got = {
      status: await text("#xStatus"), cost: await text("#xCost"), lb: await text("#xLb"), gap: await text("#xGap"),
      rows: await page.$$eval("#routesTable tbody tr", (r) => r.length), lines: await page.$$eval("#map polyline", (p) => p.length),
      summary: await text("#routesBox summary"), compare: await text("#exactCompare"), line: await text("#exactStatus"),
      seg: await page.$eval("#showSeg", (e) => !e.hidden), buttons: await page.$$eval("#solveBtn, #exactBtn", (b) => b.map((x) => x.disabled)),
    };
    const pr = [];
    if (got.status !== "Optimal") pr.push("status " + got.status);
    if (got.cost !== want || got.lb !== want) pr.push(`objective ${got.cost}, bound ${got.lb}, published ${want}`);
    if (got.gap !== "0 %") pr.push("gap " + got.gap);
    if (got.rows !== vehicles || got.lines !== vehicles) pr.push(`${got.rows} table rows and ${got.lines} map routes, published ${vehicles} vehicles`);
    if (got.summary !== "Routes (exact solution)" || !got.seg) pr.push("map toggle or table title");
    if (!/optimum/.test(got.compare)) pr.push(`comparison text: "${got.compare}"`);
    if (got.buttons.some(Boolean)) pr.push("buttons not enabled after the run");
    case_(`${id} [exact]`, pr, { ...got, heuristic: heur, summary: `optimum ${got.cost} with ${got.rows} vehicles in the page, published ${want}; ${got.compare}` });
    if (id === "C101-25") {
      await page.screenshot({ path: path.join(outDir, "ui-exact-C101-25.png") });
      // the other map: back to the PyVRP routes and forth again
      await page.click('#showSeg button[data-show="heur"]');
      const back = await text("#routesBox summary");
      await page.click('#showSeg button[data-show="exact"]');
      if (back !== "Routes" || (await text("#routesBox summary")) !== "Routes (exact solution)") fail("map toggle does not switch the routes table");
      else ok("map toggle switches between the PyVRP and the exact routes");
      // the model file
      await page.click("#lpBtn");
      const lp = await page.evaluate(async () => (window.__blobs.length ? await window.__blobs[window.__blobs.length - 1].text() : ""));
      const dl = await page.evaluate(() => window.__download);
      const lpp = [];
      if (!/^\\ VRPTW model of "Solomon C101/.test(lp)) lpp.push("header: " + lp.slice(0, 60));
      if (!/\nMinimize\n/.test(lp) || !/\nSubject To\n/.test(lp) || !/\nBinaries\n/.test(lp) || !/End\n$/.test(lp)) lpp.push("sections missing");
      if (dl !== "C101-25-model.lp") lpp.push("file name " + dl);
      case_("C101-25 [model file]", lpp, { bytes: lp.length, summary: `${lp.length} bytes, file ${dl}` });
    }
  }

  // ---- 3. pickup and delivery
  await pick("lc101-25");
  await setVal("#exactTime", 60);
  await page.click("#exactBtn");
  await exactDone();
  {
    const got = { status: await text("#xStatus"), cost: await text("#xCost"), rows: await page.$$eval("#routesTable tbody tr", (r) => r.length), stops: await page.$$eval("#routesTable tbody tr td:nth-child(2)", (c) => c.map((x) => Number(x.textContent))) };
    const pr = [];
    if (got.status !== "Optimal") pr.push("status " + got.status);
    if (got.cost !== "360.24") pr.push("objective " + got.cost + ", expected 360.24");
    if (got.rows !== 5) pr.push(got.rows + " routes");
    if (got.stops.reduce((a, b) => a + b, 0) !== 50) pr.push("stops " + got.stops.join("+"));
    case_("lc101-25 [exact]", pr, { ...got, summary: `optimum ${got.cost} in ${got.rows} routes (50 stops)` });
  }

  // ---- 4. a hard instance: stops at the time limit with a bound and a gap
  await pick("RC208-10");
  await setVal("#seed", 1);
  await setVal("#maxIter", 300);
  await page.click("#solveBtn");
  await finishHeur();
  await setVal("#exactTime", 3);
  await page.click("#exactBtn");
  await exactDone(60000);
  {
    const got = { status: await text("#xStatus"), cost: await text("#xCost"), lb: await text("#xLb"), gap: await text("#xGap"), nodes: await text("#xNodes"), line: await text("#exactStatus"), compare: await text("#exactCompare") };
    const pr = [];
    if (got.status !== "Time limit") pr.push("status " + got.status);
    if (got.lb === "–" || got.cost === "–") pr.push("no bound or objective: " + JSON.stringify(got));
    if (got.gap === "0 %" || got.gap === "–") pr.push("gap " + got.gap);
    if (!/at most .* above the optimum/.test(got.compare)) pr.push(`comparison: "${got.compare}"`);
    case_("RC208-10 [time limit]", pr, { ...got, summary: `${got.status}: objective ${got.cost}, lower bound ${got.lb}, gap ${got.gap}` });
  }

  // ---- 5. Stop
  await setVal("#exactTime", 120);
  await page.click("#exactBtn");
  await page.waitForFunction("/^Solving/.test(document.getElementById('exactStatus').textContent)", { timeout: 30000 });
  await new Promise((r) => setTimeout(r, 1500));
  const t1 = Date.now();
  await page.click("#exactStop");
  await exactDone(10000);
  {
    const secs = (Date.now() - t1) / 1000;
    const got = { status: await text("#xStatus"), line: await text("#exactStatus"), solve: await page.$eval("#solveBtn", (b) => b.disabled), exact: await page.$eval("#exactBtn", (b) => b.disabled) };
    const pr = [];
    if (got.status !== "Stopped" || !/^Stopped/.test(got.line)) pr.push(`status "${got.status}" / "${got.line}"`);
    if (secs > 3) pr.push(`stop took ${secs.toFixed(1)} s`);
    if (got.solve || got.exact) pr.push("buttons stay disabled after Stop");
    case_("RC208-10 [stop]", pr, { ...got, seconds: +secs.toFixed(2), summary: `${got.line} (${secs.toFixed(2)} s)` });
    // and the solver can be started again after a Stop (a new worker)
    await setVal("#exactTime", 2);
    await page.click("#exactBtn");
    await exactDone(60000);
    const again = await text("#xStatus");
    if (!/^(Time limit|Optimal)$/.test(again)) fail("a run after Stop ended with " + again); else ok("a second run after Stop works (" + again + ")");
  }

  // ---- 6. a table of your own
  await page.click('.seg button[data-src="csv"]');
  await setVal("#csvText", ["x,y,demand,ready,due,service", "50,50,0,0,500,0", "60,70,4,0,200,5", "75,60,3,10,300,5", "80,40,5,50,400,5", "65,30,2,0,300,5", "40,20,6,100,500,5", "25,35,4,0,500,5"].join("\n"));
  await setVal("#csvCap", 10);
  await setVal("#csvVeh", 4);
  await page.click("#csvUse");
  await page.waitForFunction("!document.getElementById('instInfo').hidden && /6 customers/.test(document.getElementById('instInfo').textContent)", { timeout: 5000 });
  await setVal("#exactTime", 30);
  await page.click("#exactBtn");
  await exactDone();
  {
    const got = { status: await text("#xStatus"), cost: await text("#xCost"), rows: await page.$$eval("#routesTable tbody tr", (r) => r.length) };
    const pr = [];
    if (!/^(Optimal|No solution)$/.test(got.status)) pr.push("status " + got.status);
    case_("csv table [exact]", pr, { ...got, summary: `${got.status}, objective ${got.cost}, ${got.rows} routes` });
  }

  // ---- 7. a limit on the number of vehicles reaches the model: 24 units of demand at capacity 10 need 3 vehicles
  await page.$eval("#maxVeh", (e) => { e.value = "2"; e.dispatchEvent(new Event("change", { bubbles: true })); });
  await page.click("#exactBtn");
  await exactDone();
  {
    const got = { status: await text("#xStatus"), line: await text("#exactStatus") };
    const pr = [];
    if (got.status !== "No solution exists") pr.push("status " + got.status);
    case_("csv table [exact, at most 2 vehicles]", pr, { ...got, summary: `${got.status}` });
  }
} catch (e) {
  fail("test aborted: " + e.message);
  try { await (await browser.pages())[1]?.screenshot({ path: path.join(outDir, "ui-exact-abort.png") }); } catch {}
} finally {
  await writeFile(path.join(outDir, "ui-exact-report.json"), JSON.stringify(report, null, 1));
  await browser.close();
  server.close();
}
console.log(report.problems.length ? `${report.problems.length} problem(s)` : "all exact-solution UI checks passed");
process.exit(report.problems.length ? 1 : 0);
