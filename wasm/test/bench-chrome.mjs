// Headless Chrome timing of the WASM engine (needs puppeteer-core and a Chrome binary).
//   node bench-chrome.mjs <site-dir> <out.json>
// <site-dir> holds vrp_engine.mjs/.wasm, bench-lib.mjs, bench.html, cases.json and the instances.
import http from "node:http";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import puppeteer from "puppeteer-core";

const [siteDir, outPath] = process.argv.slice(2);
const types = { ".html": "text/html", ".mjs": "text/javascript", ".js": "text/javascript",
                ".wasm": "application/wasm", ".json": "application/json", ".txt": "text/plain" };

const root = path.resolve(siteDir);
const server = http.createServer(async (req, res) => {
  const file = path.join(root, decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
  try {
    const body = await readFile(file);
    res.writeHead(200, { "content-type": types[path.extname(file)] ?? "application/octet-stream" });
    res.end(body);
  } catch { res.writeHead(404).end(); }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const url = `http://127.0.0.1:${server.address().port}/bench.html`;

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome",
  headless: true,
  args: ["--no-sandbox", "--disable-gpu"],
});
let exitCode = 0;
try {
  const page = await browser.newPage();
  page.on("console", (m) => console.log("[page]", m.text()));
  page.on("pageerror", (e) => console.log("[pageerror]", e.message));
  page.on("requestfailed", (r) => console.log("[requestfailed]", r.url(), r.failure()?.errorText));
  page.on("response", (r) => { if (r.status() >= 400) console.log("[http", r.status() + "]", r.url()); });
  await page.goto(url);
  await page.waitForFunction("window.__bench !== undefined || window.__benchError !== undefined",
                             { timeout: 15 * 60 * 1000, polling: 1000 });
  const err = await page.evaluate("window.__benchError");
  if (err) throw new Error(err);
  const data = await page.evaluate("window.__bench");
  await writeFile(outPath, JSON.stringify(data, null, 1));
  console.log(data.env);
  for (const r of data.results)
    console.log(r.name, r.runs.map((x) => (x.ms / 1000).toFixed(2) + "s").join(" "));
} catch (e) {
  console.error("chrome bench failed:", e.message);
  exitCode = 1;
} finally {
  await browser.close();
  server.close();
}
process.exit(exitCode);
