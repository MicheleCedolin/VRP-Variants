"""Prepare the benchmark site directory: instances in the engine's text format
plus cases.json (used by wasm/test/bench.mjs, bench.html and bench_table.py).

    python3 -I scripts/bench_prepare.py --out build/bench-site \
        PR11A:pyvrp-src/tests/data/PR11A.vrp:dimacs:3000 ...
"""
import argparse
import json
import os
import sys

import pyvrp

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from export_instance import export  # noqa: E402

ap = argparse.ArgumentParser()
ap.add_argument("--out", required=True)
ap.add_argument("--repeats", type=int, default=3)
ap.add_argument("--seed", type=int, default=1)
ap.add_argument("case", nargs="+", help="name:path:round_func:iterations")
args = ap.parse_args()

os.makedirs(args.out, exist_ok=True)
cases = []
for spec in args.case:
    name, path, rnd, iters = spec.split(":")
    data = pyvrp.read(path, round_func=rnd)
    export(data, os.path.join(args.out, name + ".txt"))
    cases.append({"name": name, "file": name + ".txt", "iters": int(iters),
                  "repeats": args.repeats, "seed": args.seed,
                  "clients": data.num_clients, "depots": data.num_depots,
                  "vehicle_types": data.num_vehicle_types})
with open(os.path.join(args.out, "cases.json"), "w") as fh:
    json.dump(cases, fh, indent=1)
print(f"prepared {len(cases)} cases in {args.out}")
