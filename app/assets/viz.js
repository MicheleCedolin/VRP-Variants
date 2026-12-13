// SVG drawing for the route map and the convergence chart (no dependencies).
import { visitLocation } from "./model.js";
const COL = ["var(--c1)", "var(--c2)", "var(--c3)", "var(--c4)", "var(--c5)", "var(--c6)", "var(--c7)"];
const n1 = (v) => (+v).toFixed(1);
export const fmt = (v) => (v === null || v === undefined ? "–" : Math.round(v).toLocaleString("en-US"));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// data coordinates -> SVG box (uniform scale, y axis pointing up)
function fitter(xs, ys, W, H, pad) {
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const s = Math.min((W - 2 * pad) / Math.max(1e-9, x1 - x0), (H - 2 * pad) / Math.max(1e-9, y1 - y0));
  const ox = (W - s * (x1 - x0)) / 2, oy = (H - s * (y1 - y0)) / 2;
  return { X: (x) => ox + s * (x - x0), Y: (y) => H - (oy + s * (y - y0)) };
}

// Neighbouring routes should differ in colour: rank routes by the angle of their centroid.
function colourRanks(centroids, cx, cy) {
  const order = centroids.map((c, i) => [Math.atan2(c[1] - cy, c[0] - cx), i]).sort((a, b) => a[0] - b[0]);
  const rank = new Array(centroids.length);
  order.forEach(([, i], k) => { rank[i] = k; });
  return rank;
}

export function drawMap(svg, doc, routes, open = false) {
  const W = 640, H = 440;
  const n = doc.nd + doc.nc + 2 * (doc.ns || 0);
  const { X, Y } = fitter(doc.x.slice(0, n), doc.y.slice(0, n), W, H, 18);
  const P = (loc) => [X(doc.x[loc]), Y(doc.y[loc])];

  const used = new Set();
  let body = "";
  const centroids = routes.map((r) => {
    const pts = r.visits.map((c) => P(visitLocation(doc, c)));
    return [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
  });
  const cx = centroids.reduce((s, c) => s + c[0], 0) / (centroids.length || 1);
  const cy = centroids.reduce((s, c) => s + c[1], 0) / (centroids.length || 1);
  const rank = colourRanks(centroids, cx, cy);

  routes.forEach((r, k) => {
    const vt = doc.vehicleTypes[r.vehicleType];
    const pts = [P(vt[1]), ...r.visits.map((c) => P(visitLocation(doc, c))), ...(open ? [] : [P(vt[2])])];
    const colour = COL[rank[k] % COL.length];
    body += `<polyline points="${pts.map((p) => n1(p[0]) + "," + n1(p[1])).join(" ")}" fill="none" style="stroke:${colour};stroke-width:2;opacity:.9" stroke-linejoin="round" stroke-linecap="round"/>`;
    r.visits.forEach((c) => { if (c >= 0) used.add(c); });
  });

  // Customers are dots; the pickup of a request is a triangle pointing up, its delivery a triangle pointing down.
  for (let c = 0; c < n - doc.nd; c++) {
    const p = P(doc.nd + c);
    const k = routes.findIndex((r) => r.visits.includes(c));
    const fill = k >= 0 ? COL[rank[k] % COL.length] : "var(--muted)";
    const st = `style="fill:${fill};stroke:var(--panel);stroke-width:.8"`;
    if (c < doc.nc) {
      body += `<circle cx="${n1(p[0])}" cy="${n1(p[1])}" r="${k >= 0 ? 3 : 2.4}" ${st}/>`;
    } else {
      const up = (c - doc.nc) % 2 === 0, r = k >= 0 ? 3.6 : 3;
      const pts = up ? [[p[0], p[1] - r], [p[0] - r, p[1] + r], [p[0] + r, p[1] + r]] : [[p[0], p[1] + r], [p[0] - r, p[1] - r], [p[0] + r, p[1] - r]];
      body += `<polygon points="${pts.map((q) => n1(q[0]) + "," + n1(q[1])).join(" ")}" ${st}/>`;
    }
  }
  for (let d = 0; d < doc.nd; d++) {
    const p = P(d);
    body += `<rect x="${n1(p[0] - 6)}" y="${n1(p[1] - 6)}" width="12" height="12" style="fill:var(--ink);stroke:var(--panel);stroke-width:1"/>`;
    if (doc.nd > 1) body += `<text x="${n1(p[0] + 9)}" y="${n1(p[1] + 4)}" style="font-size:11px;font-weight:600;fill:var(--ink)">D${d + 1}</text>`;
  }

  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  const what = doc.ns ? `${doc.ns} requests (up triangle: pickup, down triangle: delivery)${doc.nc ? ` and ${doc.nc} customers` : ""}` : `${doc.nc} customers`;
  svg.setAttribute("aria-label", routes.length
    ? `Map of ${what} with ${routes.length} routes`
    : `Map of ${what} and ${doc.nd} depot${doc.nd > 1 ? "s" : ""}`);
  svg.innerHTML = body;
  return routes.map((_, k) => COL[rank[k] % COL.length]);
}

function niceTicks(lo, hi, count) {
  const span = hi - lo || Math.max(1, Math.abs(hi) * 0.1);
  const raw = span / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw);
  const start = Math.floor(lo / step) * step;
  const ticks = [];
  for (let v = start; v <= hi + step * 0.5; v += step) ticks.push(v);
  return ticks;
}

// points: [{t, cost}] with strictly improving costs; bks: best-known value or null; tMax: x extent in seconds
export function drawChart(svg, points, bks, tMax, f = fmt) {
  const W = 640, H = 240, L = 70, R = 16, T = 14, B = 44;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  if (!points.length) {
    svg.innerHTML = `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" style="fill:var(--muted);font-size:13px">The best cost over time appears here once a feasible solution is found.</text>`;
    svg.setAttribute("aria-label", "Convergence chart, no data yet");
    return;
  }
  const costs = points.map((p) => p.cost).concat(bks ? [bks] : []);
  let lo = Math.min(...costs), hi = Math.max(...costs);
  const pad = (hi - lo) * 0.06 || Math.abs(hi) * 0.02 || 1;
  lo -= pad; hi += pad;
  const ticks = niceTicks(lo, hi, 4).filter((v) => v >= lo && v <= hi);
  const xMax = Math.max(tMax, points[points.length - 1].t, 1e-6);
  const X = (t) => L + ((W - L - R) * t) / xMax;
  const Y = (c) => T + ((H - T - B) * (hi - c)) / (hi - lo);

  let g = "";
  for (const v of ticks) g += `<line x1="${L}" x2="${W - R}" y1="${n1(Y(v))}" y2="${n1(Y(v))}" style="stroke:var(--line)"/><text x="${L - 6}" y="${n1(Y(v) + 4)}" text-anchor="end" style="font-size:11px;fill:var(--muted)">${f(v)}</text>`;
  const xt = niceTicks(0, xMax, 5).filter((v) => v >= 0 && v <= xMax);
  for (const v of xt) g += `<text x="${n1(X(v))}" y="${H - 26}" text-anchor="middle" style="font-size:11px;fill:var(--muted)">${+v.toFixed(2)}</text>`;
  g += `<text x="${(L + W - R) / 2}" y="${H - 6}" text-anchor="middle" style="font-size:11px;fill:var(--muted)">seconds</text>`;
  if (bks) g += `<line x1="${L}" x2="${W - R}" y1="${n1(Y(bks))}" y2="${n1(Y(bks))}" style="stroke:var(--accent);stroke-dasharray:5 4"/><text x="${L + 6}" y="${n1(Y(bks) + 14)}" text-anchor="start" style="font-size:11px;fill:var(--accent)">best known ${f(bks)}</text>`;

  let d = "";
  points.forEach((p, i) => {
    d += (i ? `H${n1(X(p.t))}V${n1(Y(p.cost))}` : `M${n1(X(p.t))},${n1(Y(p.cost))}`);
  });
  d += `H${n1(X(xMax))}`;
  g += `<path d="${d}" fill="none" style="stroke:var(--data);stroke-width:2"/>`;
  const last = points[points.length - 1];
  g += `<circle cx="${n1(X(last.t))}" cy="${n1(Y(last.cost))}" r="3.5" style="fill:var(--data)"/>`;
  svg.innerHTML = g;
  svg.setAttribute("aria-label", `Best cost fell to ${f(last.cost)} after ${last.t.toFixed(1)} seconds`);
}

export { esc };
