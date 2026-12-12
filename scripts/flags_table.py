"""Compare WebAssembly build variants (headless Chrome timings, same seed and iterations).

Reads build/chrome-<variant>.json (written by wasm/test/bench-chrome.mjs) for every
variant, runs the native engine once per case for the reference cost, and prints a
markdown table. Times are medians of the repeats; "vs base" is the geometric mean over
the cases of time / mean(time of the two base builds), so values below 1 are faster.
"""
import argparse
import json
import math
import os
import statistics
import subprocess


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dir", default="build")
    ap.add_argument("--site", required=True)
    ap.add_argument("--native", required=True)
    ap.add_argument("--variants", nargs="+", required=True)
    ap.add_argument("--out-md", required=True)
    args = ap.parse_args()

    cases = json.load(open(os.path.join(args.site, "cases.json")))
    native = {}
    for c in cases:
        out = subprocess.run(
            [args.native, os.path.join(args.site, c["file"]), str(c["seed"]), str(c["iters"])],
            check=True, capture_output=True, text=True).stdout
        r = json.loads(out)
        native[c["name"]] = {"s": r["runtime"], "cost": r["cost"]}

    data = {}
    for v in args.variants:
        path = os.path.join(args.dir, f"chrome-{v}.json")
        if not os.path.exists(path):
            continue
        doc = json.load(open(path))
        data[v] = {r["name"]: r["runs"] for r in doc["results"]}
        data[v]["_env"] = doc["env"]

    def med(v, name):
        return statistics.median(x["ms"] for x in data[v][name]) / 1000

    bases = [v for v in ("base", "base2") if v in data]
    base_ref = {c["name"]: statistics.mean(med(b, c["name"]) for b in bases) for c in cases} if bases else {}

    head = "| variant | wasm KB | " + " | ".join(f"{c['name']} s" for c in cases) + " | vs base (geomean) | costs equal native |"
    sep = "|---" * (len(cases) + 4) + "|"
    rows = [head, sep,
            "| native | - | " + " | ".join(f"{native[c['name']]['s']:.2f}" for c in cases) + " | - | - |"]
    for v in args.variants:
        if v not in data:
            rows.append(f"| {v} | n/a |" + " n/a |" * (len(cases) + 2))
            continue
        times = [med(v, c["name"]) for c in cases]
        ratios = [t / base_ref[c["name"]] for t, c in zip(times, cases)] if base_ref else []
        geo = math.exp(sum(math.log(r) for r in ratios) / len(ratios)) if ratios else float("nan")
        ok = all({x["cost"] for x in data[v][c["name"]]} == {native[c["name"]]["cost"]} for c in cases)
        size = os.path.getsize(os.path.join(args.dir, f"wasm-{v}", "vrp_engine.wasm")) / 1024
        rows.append(f"| {v} | {size:.0f} | " + " | ".join(f"{t:.2f}" for t in times)
                    + f" | {geo:.3f} | {'yes' if ok else 'NO'} |")
    env = next((data[v]["_env"] for v in data), "n/a")
    text = "\n".join(rows) + f"\n\nChrome: {env}\n"
    open(args.out_md, "w").write(text)
    print(text)


main()
