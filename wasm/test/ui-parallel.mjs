// Parallel runs ("multi-start") in the browser app, headless Chrome (puppeteer-core).
//   node ui-parallel.mjs <site dir> <out dir>
// Checks: n parallel runs with seed s give exactly the best of the single runs with seeds s..s+n-1 (the iteration limit
// makes every run reproducible), the iterations are summed, Stop ends all runs and keeps the best result, the workers can
// be used again for a single run afterwards, the number of runs is limited to the processor threads of the browser, and
// the option is not offered for the latency problem (another engine, one run).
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
const num = (s) => Number(s.replace(/,/g, ""));

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 1500 });
  page.on("console", (m) => { report.console.push(`${m.type()}: ${m.text()}`); if (m.type() === "error") fail("console error: " + m.text()); });
  page.on("pageerror", (e) => fail("page error: " + e.message));
  await page.goto(base + "index.html");
  await page.waitForFunction("document.body.dataset.state === 'idle' && !document.getElementById('solveBtn').disabled", { timeout: 60000 });

  const text = (sel) => page.$eval(sel, (e) => e.textContent.trim());
  const setVal = (sel, v) => page.$eval(sel, (e, val) => { e.value = val; }, String(v));
  const finish = (ms = 120000) => page.waitForFunction("['done','infeasible','error'].includes(document.body.dataset.state)", { timeout: ms });
  const maxRuns = await page.$eval("#parallel", (e) => Number(e.max));
  const threads = await page.evaluate(() => navigator.hardwareConcurrency);
  ok(`the browser reports ${threads} threads; up to ${maxRuns} parallel runs offered`);

  // the first example: a capacitated problem with 100 customers
  const first = index.findIndex((e) => !e.truncated && e.variant !== "Latency (CCVRP)");
  await (await page.$$(".card"))[first].click();
  await page.waitForFunction(`document.querySelectorAll('.card')[${first}].getAttribute('aria-checked') === 'true' && !document.getElementById('solveBtn').disabled`, { timeout: 10000 });

  const ITER = 300;
  const run = async ({ seed, parallel, iters = ITER, limit = 120 }) => {
    await setVal("#seed", seed); await setVal("#parallel", parallel); await setVal("#timeLimit", limit); await setVal("#maxIter", iters ?? "");
    await page.click("#solveBtn");
    await finish();
    return { state: await page.evaluate(() => document.body.dataset.state), cost: num(await text("#fCost")), iters: await text("#fIter"),
             routes: await text("#fRoutes"), status: await text("#status"), rows: await page.$$eval("#routesTable tbody tr", (r) => r.length),
             parallelBox: await page.$eval("#parallel", (e) => e.value) };
  };

  const singles = [];
  for (let s = 1; s <= Math.max(2, Math.min(maxRuns, 4)); s++) {
    const r = await run({ seed: s, parallel: 1 });
    if (r.state !== "done") fail(`single run, seed ${s}: state ${r.state}`);
    singles.push(r);
  }
  ok("single runs, seeds " + singles.map((r, i) => `${i + 1}: ${r.cost}`).join(", "));

  if (maxRuns < 2) {
    ok("this browser offers one run only: the parallel checks are skipped");
  } else {
    for (const k of [2, Math.min(maxRuns, 4)].filter((v, i, a) => a.indexOf(v) === i && v >= 2)) {
      const best = Math.min(...singles.slice(0, k).map((r) => r.cost));
      const bestSeed = 1 + singles.slice(0, k).findIndex((r) => r.cost === best);
      const r = await run({ seed: 1, parallel: k });
      const problems = [];
      if (r.state !== "done") problems.push("state " + r.state);
      if (r.cost !== best) problems.push(`objective ${r.cost} != best of the single runs ${best}`);
      if (r.iters !== (k * ITER).toLocaleString("en-US")) problems.push(`iterations ${r.iters} != ${k * ITER}`);
      if (!new RegExp(`in ${k} parallel runs, best from the run with seed ${bestSeed}\\.`).test(r.status)) problems.push(`status "${r.status}"`);
      if (r.rows !== Number(r.routes)) problems.push(`${r.rows} table rows for ${r.routes} routes`);
      report.cases.push({ id: `parallel ${k}`, ...r, problems });
      if (problems.length) fail(`${k} parallel runs: ${problems.join("; ")}`);
      else ok(`${k} parallel runs: objective ${r.cost} = best of seeds 1..${k} (seed ${bestSeed}), ${r.iters} iterations in total`);
    }

    // a request for more runs than the browser has threads is limited
    const big = await run({ seed: 1, parallel: 99 });
    if (Number(big.parallelBox) !== maxRuns) fail(`99 parallel runs became ${big.parallelBox}, expected ${maxRuns}`);
    else ok(`99 parallel runs are limited to ${maxRuns}`);

    // Stop ends all runs, keeps the best result
    await setVal("#seed", 1); await setVal("#parallel", 2); await setVal("#timeLimit", 60); await setVal("#maxIter", "");
    await page.click("#solveBtn");
    await page.waitForFunction("document.getElementById('fIter').textContent.trim() !== '–' && document.getElementById('fCost').textContent.trim() !== '–'", { timeout: 30000 });
    await new Promise((r) => setTimeout(r, 700));
    await page.click("#stopBtn");
    await finish(20000);
    const st = { state: await page.evaluate(() => document.body.dataset.state), status: await text("#status"), cost: await text("#fCost"), time: await text("#fTime") };
    const stProblems = [];
    if (st.state !== "done") stProblems.push("state " + st.state);
    if (!/^Stopped after/.test(st.status)) stProblems.push(`status "${st.status}"`);
    if (!/in 2 parallel runs/.test(st.status)) stProblems.push("runs missing in status");
    if (!(parseFloat(st.time) < 20)) stProblems.push(`took ${st.time}`);
    if (!/^[\d,]+$/.test(st.cost)) stProblems.push(`objective "${st.cost}"`);
    if (stProblems.length) fail("stop with 2 runs: " + stProblems.join("; "));
    else ok(`stop with 2 runs: "${st.status.slice(0, 90)}…"`);

    // the same workers serve a single run again, with the old result
    const again = await run({ seed: 1, parallel: 1 });
    if (again.cost !== singles[0].cost || again.state !== "done" || again.iters !== ITER.toLocaleString("en-US")) fail(`single run after parallel runs: ${JSON.stringify(again)}`);
    else ok(`single run after the parallel ones: objective ${again.cost} as before`);
  }

  // not offered for the latency problem
  const lat = index.findIndex((e) => e.variant === "Latency (CCVRP)");
  if (lat >= 0) {
    await (await page.$$(".card"))[lat].click();
    await page.waitForFunction(`document.querySelectorAll('.card')[${lat}].getAttribute('aria-checked') === 'true' && !document.getElementById('solveBtn').disabled`, { timeout: 10000 });
    const disabled = await page.$eval("#parallel", (e) => e.disabled);
    const noteHidden = await page.$eval("#parallelNote", (e) => e.hidden);
    if (!disabled || !noteHidden) fail(`latency: parallel input disabled=${disabled}, note hidden=${noteHidden}`);
    else ok("latency problem: parallel runs not offered (input disabled, note hidden)");
    await (await page.$$(".card"))[first].click();
    await page.waitForFunction(`document.querySelectorAll('.card')[${first}].getAttribute('aria-checked') === 'true' && !document.getElementById('solveBtn').disabled`, { timeout: 10000 });
    if (await page.$eval("#parallel", (e) => e.disabled)) fail("parallel input still disabled after returning to a PyVRP example");
  }
  await page.screenshot({ path: path.join(outDir, "ui-parallel.png") });
} catch (e) {
  fail("exception: " + (e && e.stack || e));
} finally {
  await browser.close();
  server.close();
}
await writeFile(path.join(outDir, "ui-parallel-report.json"), JSON.stringify(report, null, 1));
console.log(report.problems.length ? `${report.problems.length} problem(s)` : "all parallel-run checks passed");
process.exit(report.problems.length ? 1 : 0);
