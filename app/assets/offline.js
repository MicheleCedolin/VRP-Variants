// Offline use: registers the service worker sw.js (generated at deploy time by scripts/make_sw.py), which keeps
// the app's own files on the device. Only on https and on localhost (where browsers allow service workers); the
// app works without it. See privacy.html.
try {
  if ("serviceWorker" in navigator && (location.protocol === "https:" || /^(localhost|127\.|\[::1\])/.test(location.hostname))) {
    navigator.serviceWorker.register("sw.js").catch(() => { /* offline use is optional */ });
  }
} catch (e) { /* offline use is optional */ }
