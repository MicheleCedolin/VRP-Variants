"""How much does the best of k independent runs gain over one run? (the "Parallel runs" box of the page)

    python3 -I scripts/multistart_experiment.py --native build/native/native_solve \
        --instances PATH/TO/PyVRP/Instances --tests PATH/TO/pyvrp-src/tests/data [--seeds 8] [--iters 6000] [--jobs 2]

Per instance, the engine is run with `--seeds` seeds (1, 2, ...) and a fixed number of iterations. From those costs,
every subset of k seeds is taken (the page's k parallel runs with consecutive seeds are one such subset) and the mean
gap of the best of the subset to the best-known value is reported: the expected result of k parallel runs. The costs
of the seeds are in the CSV, so the table can be recomputed. This says nothing about the time: k runs need k
processor cores for the same wall time, or k times the time on one core; the comparison with ONE run of k times as many
iterations is the second table.
"""
import argparse
import csv
import itertools
import json
import os
import statistics
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pyvrp  # noqa: E402
from export_instance import export, shrink_blocked  # noqa: E402
from benchmark_sets import evaluate_bks  # noqa: E402

CASES = [  # name, folder ("inst" = PyVRP Instances, "tests" = PyVRP tests/data), file, rounding, best-known file (or None)
    ("CVRP X-n101-k25", "inst", "CVRP/X-n101-k25", "round", "inst"),
    ("VRPTW RC208", "tests", "RC208", "dimacs", None),
    ("VRPB X-n101-50-k13", "tests", "X-n101-50-k13", "round", None),
    ("MTVRPTWR C201R0.25", "inst", "MTVRPTWR/C201R0.25", "dimacs", "inst"),
]
KNOWN = {"RC208": 7761, "X-n101-50-k13": 19033}  # best-known values in the units of the rounding above (Solomon 776.1; Queiroga et al. 2020)


def solve(args, txt, seed, iters):
    out = subprocess.run([args.native, txt, str(seed), str(iters)], capture_output=True, text=True, check=True).stdout
    r = json.loads(out)
    assert r["feasible"], "an infeasible run"
    return r["cost"]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--native", required=True)
    ap.add_argument("--instances", required=True)
    ap.add_argument("--tests", required=True)
    ap.add_argument("--seeds", type=int, default=8)
    ap.add_argument("--iters", type=int, default=6000)
    ap.add_argument("--jobs", type=int, default=1)
    ap.add_argument("--out", default="")
    args = ap.parse_args()
    root = {"inst": args.instances, "tests": args.tests}
    ks = [k for k in (1, 2, 4, 8) if k <= args.seeds]
    rows, table, table2 = [], [], []
    for name, where, rel, rnd, bks_from in CASES:
        path = os.path.join(root[where], rel + ".vrp")
        data = shrink_blocked(pyvrp.read(path, round_func=rnd))
        bks = evaluate_bks(pyvrp, data, path[:-4] + ".sol")[0] if bks_from else KNOWN[os.path.basename(rel)]
        with tempfile.TemporaryDirectory() as tmp:
            txt = os.path.join(tmp, "i.txt")
            export(data, txt)
            with ThreadPoolExecutor(args.jobs) as ex:
                costs = list(ex.map(lambda s: solve(args, txt, s, args.iters), range(1, args.seeds + 1)))
            long_cost = solve(args, txt, 1, args.iters * 4)  # one run with four times the iterations (one seed: an indication)
        rows += [(name, s, args.iters, c, bks) for s, c in zip(range(1, args.seeds + 1), costs)]
        gap = lambda v: 100.0 * (v - bks) / bks  # noqa: E731
        cells = [f"{gap(statistics.fmean(min(c) for c in itertools.combinations(costs, k))):+.2f}" for k in ks]
        table.append(f"| {name} | {bks} | " + " | ".join(cells) + f" | {gap(min(costs)):+.2f} |")
        table2.append(f"| {name} | {gap(statistics.fmean(costs)):+.2f} | {gap(statistics.fmean(min(c) for c in itertools.combinations(costs, 4))) if args.seeds >= 4 else float('nan'):+.2f} | {gap(long_cost):+.2f} |")
        print(table[-1], flush=True)
    print(f"\nMean gap to the best-known value in %, {args.iters} iterations per run, {args.seeds} seeds, all subsets of k seeds:\n")
    print("| Instance | Best known | " + " | ".join(f"best of {k}" for k in ks) + " | best of all seeds seen |")
    print("|---|---|" + "---|" * (len(ks) + 1))
    print("\n".join(table))
    print(f"\nSame work, other use: {args.iters} iterations x 4 runs, the best of them, or one run of {4 * args.iters} iterations (seed 1):\n")
    print("| Instance | one run | best of 4 runs | one run of 4x iterations |")
    print("|---|---|---|---|")
    print("\n".join(table2))
    if args.out:
        with open(args.out, "w", newline="") as fh:
            w = csv.writer(fh)
            w.writerow(["instance", "seed", "iterations", "cost", "bks"])
            w.writerows(rows)


if __name__ == "__main__":
    main()
