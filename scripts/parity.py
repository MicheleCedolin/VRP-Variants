"""Parity test: the C++ engine (wasm/src/pyvrp_engine.cpp, native build) against
Python PyVRP 0.14.1 at the same seed and iteration budget.

Compares, per (instance, seed):
  * the full per-iteration trace (current/candidate/best penalised cost and
    feasibility, i.e. PyVRP's Statistics data),
  * the final best solution (feasibility, cost, distance, routes).

    python3 scripts/parity.py --native build/native/native_solve \
        --instance X-n101-k25.vrp --round round --seeds 1 2 3 --iters 2000

Exit status 1 if any case differs. Run with `python3 -I` from outside the
PyVRP source tree so that the pip package is the one imported.
"""
from __future__ import annotations

import argparse
import csv
import json
import math
import os
import subprocess
import sys
import tempfile
import time

import pyvrp
from pyvrp import solve
from pyvrp.stop import MaxIterations

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from export_instance import export, fleet_first, open_routes, shrink_blocked, spd_pickups  # noqa: E402


def run_python(data, seed, iters):
    t = time.perf_counter()
    res = solve(data, stop=MaxIterations(iters), seed=seed, display=False)
    elapsed = time.perf_counter() - t
    # Visits are numbered as the engine does: client c is c, pickup of shipment s is nc + 2 s, its delivery nc + 2 s + 1,
    # and a depot d in the middle of a route (a reload) is -1 - d. The start and the end of a route are left out.
    nc = data.num_clients

    def visits(route):
        sched = route.schedule()
        out = []
        for pos, a in enumerate(sched):
            if a.is_client():
                out.append(a.idx)
            elif a.is_pickup() or a.is_delivery():
                out.append(nc + 2 * a.idx + int(a.is_delivery()))
            elif 0 < pos < len(sched) - 1:
                out.append(-1 - a.idx)
        return out

    routes = [visits(r) for r in res.best.routes()]
    trace = [
        (d.current_cost, int(d.current_feas), d.candidate_cost,
         int(d.candidate_feas), d.best_cost, int(d.best_feas))
        for d in res.stats.data
    ]
    cost = res.cost()
    return {
        "feasible": int(res.is_feasible()),
        "cost": None if math.isinf(cost) else int(cost),
        "distance": int(res.best.distance()),
        "iterations": res.num_iterations,
        "routes": routes,
        "trace": trace,
        "seconds": elapsed,
    }


def run_native(binary, inst_path, seed, iters):
    with tempfile.NamedTemporaryFile("w+", suffix=".csv") as tf:
        t = time.perf_counter()
        out = subprocess.run(
            [binary, inst_path, str(seed), str(iters), tf.name],
            check=True, capture_output=True, text=True,
        ).stdout
        elapsed = time.perf_counter() - t
        res = json.loads(out)
        rows = list(csv.reader(open(tf.name)))[1:]
    res["trace"] = [tuple(int(v) for v in r) for r in rows]
    res["seconds"] = elapsed
    if res["cost"] == 2**63 - 1:
        res["cost"] = None
    return res


def compare(py, nat):
    problems = []
    for key in ("feasible", "cost", "distance", "iterations"):
        if py[key] != nat[key]:
            problems.append(f"{key}: python={py[key]} native={nat[key]}")
    if py["routes"] != nat["routes"]:
        same_set = sorted(map(tuple, py["routes"])) == sorted(map(tuple, nat["routes"]))
        problems.append("routes differ" + (" (same set, other order)" if same_set else ""))
    first = next(
        (i for i, (a, b) in enumerate(zip(py["trace"], nat["trace"])) if a != b),
        None,
    )
    if first is None and len(py["trace"]) != len(nat["trace"]):
        first = min(len(py["trace"]), len(nat["trace"]))
    if first is not None:
        a = py["trace"][first] if first < len(py["trace"]) else None
        b = nat["trace"][first] if first < len(nat["trace"]) else None
        problems.append(f"trace diverges at iteration {first + 1}: python={a} native={b}")
    return problems


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--native", required=True)
    ap.add_argument("--instance", required=True, nargs="+")
    ap.add_argument("--round", default="round", dest="round_func")
    ap.add_argument("--seeds", type=int, nargs="+", default=[1, 2, 3])
    ap.add_argument("--iters", type=int, default=1000)
    ap.add_argument("--open", action="store_true",
                    help="open routes: client -> depot distances and durations set to 0 (OVRP)")
    ap.add_argument("--fleet", action="store_true",
                    help="fewer vehicles first: a fixed cost per vehicle larger than the one-customer-per-route solution")
    ap.add_argument("--spd", type=int, metavar="SEED",
                    help="simultaneous pickup and delivery: derive a pickup for every customer (export_instance.spd_pickups)")
    ap.add_argument("--json", help="write all results to this file")
    args = ap.parse_args()

    failed = 0
    report = []
    with tempfile.TemporaryDirectory() as tmp:
        for path in args.instance:
            name = os.path.basename(path)
            data = shrink_blocked(pyvrp.read(path, round_func=args.round_func))  # site-dependent: see export_instance
            if args.spd is not None:
                data = spd_pickups(data, args.spd)
            if args.fleet:
                data = fleet_first(data)  # on the closed problem
            if args.open:
                data = open_routes(data)
            inst = os.path.join(tmp, name + ".txt")
            export(data, inst)
            for seed in args.seeds:
                py = run_python(data, seed, args.iters)
                nat = run_native(args.native, inst, seed, args.iters)
                problems = compare(py, nat)
                status = "OK  " if not problems else "FAIL"
                failed += bool(problems)
                print(f"{status} {name}{' [open]' if args.open else ''}{' [fleet]' if args.fleet else ''}{' [spd]' if args.spd is not None else ''} seed={seed} iters={args.iters} "
                      f"cost={py['cost']} py={py['seconds']:.2f}s "
                      f"native={nat['seconds']:.2f}s")
                for p in problems:
                    print("     -", p)
                report.append({"instance": name, "seed": seed,
                               "iters": args.iters, "ok": not problems,
                               "problems": problems, "cost": py["cost"],
                               "py_seconds": py["seconds"],
                               "native_seconds": nat["seconds"]})
    if args.json:
        json.dump(report, open(args.json, "w"), indent=1)
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
