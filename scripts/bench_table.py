"""Native timing plus the Node and Chrome results -> markdown table and JSON.

The three environments run the same deterministic search (same seed and
iteration count), so costs must agree; only the time differs.
"""
import argparse
import json
import os
import statistics
import subprocess


def native_runs(binary, site, case):
    runs = []
    for _ in range(case["repeats"]):
        out = subprocess.run(
            [binary, os.path.join(site, case["file"]), str(case["seed"]), str(case["iters"])],
            check=True, capture_output=True, text=True).stdout
        res = json.loads(out)
        runs.append({"ms": res["runtime"] * 1000, "cost": res["cost"],
                     "iterations": res["iterations"], "feasible": res["feasible"]})
    return runs


def load(path):
    if not path or not os.path.exists(path):
        return None
    with open(path) as fh:
        return json.load(fh)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--site", required=True)
    ap.add_argument("--native", required=True)
    ap.add_argument("--node")
    ap.add_argument("--chrome")
    ap.add_argument("--out-md", required=True)
    ap.add_argument("--out-json", required=True)
    args = ap.parse_args()

    cases = load(os.path.join(args.site, "cases.json"))
    node, chrome = load(args.node), load(args.chrome)
    by_name = lambda doc: {r["name"]: r["runs"] for r in doc["results"]} if doc else {}
    node_runs, chrome_runs = by_name(node), by_name(chrome)

    rows, report = [], []
    for c in cases:
        nat = native_runs(args.native, args.site, c)
        envs = {"native": nat, "node": node_runs.get(c["name"]), "chrome": chrome_runs.get(c["name"])}
        med = {k: statistics.median(r["ms"] for r in v) / 1000 for k, v in envs.items() if v}
        first = {k: v[0]["ms"] / 1000 for k, v in envs.items() if v}
        costs = {k: {r["cost"] for r in v} for k, v in envs.items() if v}
        same = len(set().union(*[frozenset(s) for s in costs.values()])) == 1
        fmt = lambda k: (f"{med[k]:.2f} ({first[k]:.2f})" if k in med else "n/a")
        ratio = lambda k: (f"{med[k] / med['native']:.2f}x" if k in med else "n/a")
        rows.append(f"| {c['name']} | {c['clients']} | {c['iters']} | {fmt('native')} | "
                    f"{fmt('node')} | {ratio('node')} | {fmt('chrome')} | {ratio('chrome')} | "
                    f"{'yes' if same else 'NO'} |")
        report.append({"case": c, "median_s": med, "first_s": first, "costs_equal": same,
                       "costs": {k: sorted(v) for k, v in costs.items()}})

    md = ["| instance | clients | iterations | native s, median (first) | Node WASM s | Node/native | "
          "Chrome WASM s | Chrome/native | same cost in all |",
          "|---|---|---|---|---|---|---|---|---|", *rows, "",
          f"Node: {node['env'] if node else 'n/a'}", "",
          f"Chrome: {chrome['env'] if chrome else 'n/a'}"]
    with open(args.out_md, "w") as fh:
        fh.write("\n".join(md) + "\n")
    with open(args.out_json, "w") as fh:
        json.dump(report, fh, indent=1)
    print("\n".join(md))


main()
