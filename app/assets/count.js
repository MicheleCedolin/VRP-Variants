// Anonymous usage counts with GoatCounter (see privacy.html).
//
// Sent as an image request to the GoatCounter endpoint, so no third-party script runs on the page and the
// Content-Security-Policy keeps connect-src 'self'. What is sent: the page path or an event name such as
// "solve-variants", the page title and, for page views, the referring page. Never an instance, a setting or a
// result. Nothing is counted from file://, localhost, or when the browser sends Do Not Track or Global Privacy
// Control. The same GoatCounter site as VRP Solver is used; paths and event names carry "variants".
const GC = "https://michelecedolin.goatcounter.com/count";

export function beaconUrl(path, { view, title, referrer, rnd }) {
  const q = new URLSearchParams({ p: path, t: view ? title : path, e: view ? "false" : "true", rnd });
  if (view && referrer) q.set("r", referrer);
  return GC + "?" + q.toString();
}

export function countingAllowed(loc, nav) {
  if (loc.protocol !== "https:") return false;
  if (/^(localhost|127\.|\[::1\])/.test(loc.hostname)) return false;
  if (nav && (nav.doNotTrack === "1" || nav.globalPrivacyControl === true)) return false;
  return true;
}

export function count(name, view = false) {
  try {
    if (!countingAllowed(location, navigator)) return;
    const rnd = Math.random().toString(36).slice(2);
    new Image().src = beaconUrl(name, { view, title: document.title, referrer: document.referrer, rnd });
  } catch (e) { /* counting is optional */ }
}
