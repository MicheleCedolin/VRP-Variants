// Unit test of the anonymous usage counter (app/assets/count.js): what is sent, and when nothing is sent.
//   node count.test.mjs <app dir>
import { pathToFileURL } from "node:url";
import path from "node:path";
import assert from "node:assert/strict";

const { beaconUrl, countingAllowed } = await import(pathToFileURL(path.resolve(process.argv[2], "assets/count.js")).href);

const u = new URL(beaconUrl("solve-variants", { view: false, title: "VRP Variants", referrer: "https://x.example/", rnd: "abc" }));
assert.equal(u.origin + u.pathname, "https://michelecedolin.goatcounter.com/count");
assert.deepEqual([...u.searchParams.keys()].sort(), ["e", "p", "rnd", "t"]);   // no referrer for events
assert.equal(u.searchParams.get("e"), "true");
assert.equal(u.searchParams.get("p"), "solve-variants");
assert.equal(u.searchParams.get("t"), "solve-variants");

const v = new URL(beaconUrl("/VRP-Variants/", { view: true, title: "VRP Variants", referrer: "https://x.example/", rnd: "abc" }));
assert.deepEqual([...v.searchParams.keys()].sort(), ["e", "p", "r", "rnd", "t"]);
assert.equal(v.searchParams.get("e"), "false");

const https = { protocol: "https:", hostname: "michelecedolin.com" };
assert.equal(countingAllowed(https, {}), true);
assert.equal(countingAllowed({ protocol: "file:", hostname: "" }, {}), false);
assert.equal(countingAllowed({ protocol: "http:", hostname: "example.org" }, {}), false);
for (const h of ["localhost", "127.0.0.1", "[::1]"]) assert.equal(countingAllowed({ protocol: "https:", hostname: h }, {}), false, h);
assert.equal(countingAllowed(https, { doNotTrack: "1" }), false);
assert.equal(countingAllowed(https, { globalPrivacyControl: true }), false);
console.log("OK   usage counter: only path/event, title, referrer (page views) are sent; nothing on localhost, file:, DNT or GPC");
