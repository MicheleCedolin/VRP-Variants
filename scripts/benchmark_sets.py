"""Run the native engine on the PyVRP benchmark sets and compare with the best-known solutions (BKS).

    python3 -I scripts/benchmark_sets.py run --instances PATH/TO/PyVRP/Instances --native build/native/native_solve \
        --sets CVRP VRPB --seeds 1 2 3 --iters-per-customer 50 --out results/shard0.csv [--shard 0/8] [--jobs 2] [--limit 3]
    python3 -I scripts/benchmark_sets.py summary results/*.csv [--detail]
    python3 -I scripts/benchmark_sets.py compare earlier.csv new.csv --checkpoint 50

Design (so that the numbers can be reproduced and compared):
  * The run is limited by iterations, not by time: the same seed and iteration count give the same routes on every
    machine (the engine is the exact C++ port of PyVRP 0.14.1 ILS, see scripts/parity.py), only the wall time differs.
    The budget is max(1000, iters-per-customer * n), n = customers (+ 2 per shipment).
  * The best-known cost is NOT taken from the "Cost" line of the .sol file: the solution is read with PyVRP and
    evaluated on the instance exactly as the engine reads it (same rounding), so the units are always the engine's. The
    line of the file is kept in the column bks_file; the two differ by the scale of the set (for example 10 for the
    DIMACS rounding of the time-window sets) and, for the MDVRPTW file, by more than that (see docs/benchmarks.md).
  * Checkpoints (--checkpoints-per-customer 50 100 200, with --iters-per-customer 500): one run reports the best cost
    and the seconds spent at each checkpoint (the column "checkpoints", JSON). The search does not depend on the iteration
    limit, so the cost at checkpoint k is the cost of a run with that limit and the same seed; "compare" checks it
    against an earlier sweep. Seconds are those of the engine (setup and search, no process start or file reading).
  * Sharding: --shard i/N takes every N-th instance after sorting by size (largest first), so the shards are balanced
    and any scheduler can run them as independent jobs. Rows are appended as they finish; an existing CSV is resumed.
"""
import argparse
import csv
import glob
import json
import os
import statistics
import subprocess
import sys
import tempfile
import threading
import time
from concurrent.futures import ThreadPoolExecutor

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

# set name -> (directory below the instances folder, rounding as in scripts/export_examples.py)
SETS = {
    "CVRP": ("CVRP", "round"),
    "HFVRP": ("HFVRP", "round"),
    "VRPB": ("VRPB", "round"),
    "VRPTW-Solomon": ("VRPTW/Solomon", "dimacs"),
    "VRPTW-GH1000": ("VRPTW", "dimacs"),
    "MDVRPTW": ("MDVRPTW", "dimacs"),
    "PDPTW-Li100": ("PDPTW/Li100", "exact"),
    "PDPTW-Li200": ("PDPTW/Li200", "exact"),
    "PDPTW-Li400": ("PDPTW/Li400", "exact"),
    "PDPTW-Li600": ("PDPTW/Li600", "exact"),
    "PDPTW-Li800": ("PDPTW/Li800", "exact"),
    "PCVRPTW": ("PCVRPTW", "dimacs"),
    "MTVRPTWR": ("MTVRPTWR", "dimacs"),
    "SDVRPTW": ("SDVRPTW", "exact"),
    "GVRP": ("GVRP", "round"),
}
FIELDS = ["set", "instance", "n", "seed", "iters", "iterations", "cost", "feasible", "routes", "bks", "bks_file",
          "gap_pct", "sec", "rounding", "error", "checkpoints"]


def instance_list(root, set_name):
    sub, _ = SETS[set_name]
    return sorted(glob.glob(os.path.join(root, sub, "*.vrp")))


def read_n(path):
    """Customers from the DIMENSION line (cheap; the exact count after reading is in the CSV)."""
    with open(path) as fh:
        for line in fh:
            if line.upper().startswith("DIMENSION"):
                return int(line.split(":")[1]) - 1
            if line.upper().startswith("NODE_COORD_SECTION"):
                break
    return 0


def evaluate_bks(pyvrp, data, sol_path):
    """Cost of the .sol file as the engine would count it, or None if it cannot be read on this instance."""
    if not os.path.exists(sol_path):
        return None, None
    file_cost = None
    with open(sol_path) as fh:
        for line in fh:
            if line.lower().startswith("cost"):
                file_cost = float(line.split()[-1])
    try:
        sol = pyvrp.read_solution(sol_path, data)
        ev = pyvrp.CostEvaluator([1e6] * max(1, data.num_load_dimensions), 1e6, 1e6)
        cost = int(ev.cost(sol)) if sol.is_feasible() else None
    except Exception:  # noqa: BLE001 - a solution that does not read is reported as missing, not as an error of the run
        cost = None
    return cost, file_cost


def run_instance(args, set_name, path, writer, lock):
    import pyvrp
    from export_instance import export, shrink_blocked

    rounding = SETS[set_name][1]
    name = os.path.splitext(os.path.basename(path))[0]
    base = dict.fromkeys(FIELDS, "")
    base.update(set=set_name, instance=name, rounding=rounding)
    try:
        data = shrink_blocked(pyvrp.read(path, round_func=rounding))
        n = data.num_clients + 2 * data.num_shipments
        bks, bks_file = evaluate_bks(pyvrp, data, path[:-4] + ".sol")
        iters = max(1000, int(args.iters_per_customer * n))
        cps = {}  # iterations -> per-customer label, in the same units as the budget (at least 1000)
        for c in args.checkpoints_per_customer:
            cps.setdefault(max(1000, int(c * n)), c)
        with tempfile.TemporaryDirectory() as tmp:
            txt = os.path.join(tmp, "i.txt")
            export(data, txt)
            for seed in args.seeds:
                row = dict(base, n=n, seed=seed, iters=iters, bks=bks if bks is not None else "",
                           bks_file=bks_file if bks_file is not None else "")
                if (set_name, name, str(seed)) in args.done:
                    continue
                t0 = time.perf_counter()
                try:
                    cmd = [args.native, txt, str(seed), str(iters)]
                    if cps:
                        cmd.append("checkpoints=" + ",".join(str(k) for k in sorted(cps)))
                    out = subprocess.run(cmd, capture_output=True, text=True, check=True, timeout=args.timeout).stdout
                    r = json.loads(out)
                    row.update(iterations=r["iterations"], cost=r["cost"], feasible=int(bool(r["feasible"])),
                               routes=len(r["routes"]))
                    if r["feasible"] and bks:
                        row["gap_pct"] = f"{100.0 * (r['cost'] - bks) / bks:.4f}"
                    if cps:
                        row["checkpoints"] = json.dumps(
                            [{"c": cps[cp["iterations"]], "iterations": cp["iterations"], "feasible": cp["feasible"],
                              "cost": cp["cost"] if cp["feasible"] else None,
                              "gap_pct": round(100.0 * (cp["cost"] - bks) / bks, 4) if cp["feasible"] and bks else None,
                              "sec": round(cp["runtime"], 3)} for cp in r["checkpoints"]], separators=(",", ":"))
                except Exception as e:  # noqa: BLE001
                    row["error"] = type(e).__name__ + ": " + str(e)[:120]
                row["sec"] = f"{time.perf_counter() - t0:.2f}"
                with lock:
                    writer.writerow(row)
                    args.fh.flush()
                print(f"{set_name:14s} {name:24s} n={n:5d} seed={seed} cost={row['cost']} bks={bks} "
                      f"gap={row['gap_pct'] or '-'} {row['sec']}s {row['error']}", file=sys.stderr, flush=True)
    except Exception as e:  # noqa: BLE001 - an instance the engine does not take is recorded once and skipped
        row = dict(base, error="export: " + type(e).__name__ + ": " + str(e)[:120])
        with lock:
            writer.writerow(row)
            args.fh.flush()
        print(f"{set_name:14s} {name:24s} {row['error']}", file=sys.stderr, flush=True)


def cmd_run(args):
    args.seeds = [int(s) for s in args.seeds]
    args.checkpoints_per_customer = sorted({float(c) for c in args.checkpoints_per_customer})
    if args.checkpoints_per_customer and args.checkpoints_per_customer[-1] > args.iters_per_customer:
        sys.exit("--checkpoints-per-customer must not exceed --iters-per-customer")
    jobs = []
    for s in args.sets:
        paths = instance_list(args.instances, s)
        if args.limit and len(paths) > args.limit:  # evenly spread over the sizes: the smallest, the largest and between
            k = args.limit
            paths = sorted(paths, key=lambda p: (read_n(p), p))
            paths = [paths[round(i * (len(paths) - 1) / max(1, k - 1))] for i in range(k)]
        jobs += [(s, p, read_n(p)) for p in paths]
    jobs.sort(key=lambda j: (-j[2], j[0], j[1]))
    i, n = (int(x) for x in args.shard.split("/"))
    jobs = jobs[i::n]
    args.done = set()
    new = not os.path.exists(args.out) or os.path.getsize(args.out) == 0
    if not new:
        with open(args.out) as fh:
            for r in csv.DictReader(fh):
                if r["cost"] != "" or r["error"]:
                    args.done.add((r["set"], r["instance"], r["seed"]))
    os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
    fieldnames = FIELDS
    if not new:  # an existing file keeps its own columns, so that a resumed run stays consistent
        with open(args.out) as fh:
            fieldnames = next(csv.reader(fh))
        if args.checkpoints_per_customer and "checkpoints" not in fieldnames:
            sys.exit(f"{args.out} has no column 'checkpoints': use another file")
    args.fh = open(args.out, "a", newline="")
    writer = csv.DictWriter(args.fh, fieldnames, restval="", extrasaction="ignore")
    if new:
        writer.writeheader()
    lock = threading.Lock()
    print(f"shard {i}/{n}: {len(jobs)} instances, seeds {args.seeds}, budget {args.iters_per_customer} iterations per "
          f"customer, {len(args.done)} runs already in {args.out}", file=sys.stderr)
    with ThreadPoolExecutor(max_workers=args.jobs) as ex:
        list(ex.map(lambda j: run_instance(args, j[0], j[1], writer, lock), jobs))
    args.fh.close()


def budget_table(ok, order):
    """Runs with checkpoints: the gap and the seconds as a function of the budget, per set."""
    cp_rows = [(r, json.loads(r["checkpoints"])) for r in ok if r.get("checkpoints")]
    if not cp_rows:
        return
    cs = sorted({cp["c"] for _, cps in cp_rows for cp in cps})
    print("\n### Budget: gap % to the BKS at each checkpoint (best of the seeds / mean of the seeds) and mean seconds of a run until then\n\n"
          "Checkpoints in iterations per customer; seconds are those of the engine on the machines of the sweep (shared nodes: indicative).\n\n| Set | "
          + " | ".join(f"{c:g}" for c in cs) + " |\n|---|" + "---|" * len(cs))
    for s_ in sorted({r["set"] for r, _ in cp_rows}, key=order):
        cells = []
        for c in cs:
            per, secs = {}, []
            for r, cps in cp_rows:
                if r["set"] != s_:
                    continue
                for cp in cps:
                    if cp["c"] == c:
                        secs.append(cp["sec"])
                        if cp["gap_pct"] is not None:
                            per.setdefault(r["instance"], []).append(cp["gap_pct"])
            if per:
                cells.append(f"{statistics.fmean(min(v) for v in per.values()):+.2f} / "
                             f"{statistics.fmean(statistics.fmean(v) for v in per.values()):+.2f} / {statistics.fmean(secs):.0f} s")
            else:
                cells.append("-")
        print(f"| {s_} | " + " | ".join(cells) + " |")


def detail(rows):
    """Further tables for a finished sweep: how complete it is, size classes, seeds, best of the first k seeds, worst instances, time."""
    ok = [r for r in rows if r["cost"] != ""]
    feas = [r for r in ok if r["feasible"] == "1" and r["gap_pct"] != ""]
    print(f"\n### Completeness\n\n{len(rows)} rows, {len(ok)} with a result, {len(feas)} feasible with a best-known value, "
          f"{sum(1 for r in rows if r['error'])} with an error, {sum(1 for r in ok if r['feasible'] != '1')} infeasible; "
          f"{len({(r['set'], r['instance']) for r in rows})} instances, seeds {sorted({r['seed'] for r in rows})}.")
    bad = [r for r in rows if r["error"] or (r["cost"] != "" and r["feasible"] != "1")]
    for r in bad[:10]:
        print(f"  {r['set']} {r['instance']} seed {r['seed']}: {r['error'] or 'infeasible'}")

    def per_instance(rs):  # (set, instance) -> {seed: gap}
        d = {}
        for r in rs:
            d.setdefault((r["set"], r["instance"], int(r["n"])), {})[int(r["seed"])] = float(r["gap_pct"])
        return d

    inst = per_instance(feas)
    classes = [("n <= 300", 0, 300), ("301 <= n <= 600", 301, 600), ("n > 600", 601, 10**9)]
    print("\n### By size (best of the seeds; mean of seeds)\n\n| Size | Instances | Best of seeds: mean gap % | Mean of seeds: mean gap % | Best within 1 % |\n|---|---|---|---|---|")
    for name, lo, hi in classes:
        sel = [v for (s_, i_, n_), v in inst.items() if lo <= n_ <= hi]
        if sel:
            b = [min(v.values()) for v in sel]
            print(f"| {name} | {len(sel)} | {statistics.fmean(b):+.2f} | {statistics.fmean(statistics.fmean(v.values()) for v in sel):+.2f} | "
                  f"{sum(1 for g in b if g <= 1.0)} |")
    order = lambda x: list(SETS).index(x) if x in SETS else len(SETS)  # noqa: E731
    print("\n### Per set and size: best-of-seeds gap % (mean / median / 90th percentile, instances)\n\n| Set | " + " | ".join(c[0] for c in classes) + " |\n|---|" + "---|" * len(classes))
    for s_ in sorted({k[0] for k in inst}, key=order):
        cells = []
        for _, lo, hi in classes:
            g = sorted(min(v.values()) for (a, _, n_), v in inst.items() if a == s_ and lo <= n_ <= hi)
            cells.append(f"{statistics.fmean(g):+.2f} / {statistics.median(g):+.2f} / {g[min(len(g) - 1, int(0.9 * len(g)))]:+.2f} ({len(g)})" if g else "-")
        print(f"| {s_} | " + " | ".join(cells) + " |")
    seeds = sorted({int(r["seed"]) for r in feas})
    print("\n### Best of the first k seeds: mean gap % per set\n\n| Set | " + " | ".join(f"k={k}" for k in range(1, len(seeds) + 1)) + " | Mean spread of seeds (max - min, % points) |\n|---|" + "---|" * (len(seeds) + 1))
    for s_ in sorted({k[0] for k in inst}, key=order):
        vs = [v for (a, _, _), v in inst.items() if a == s_]
        cells = []
        for k in range(1, len(seeds) + 1):
            first = seeds[:k]
            g = [min(v[x] for x in first if x in v) for v in vs if any(x in v for x in first)]
            cells.append(f"{statistics.fmean(g):+.2f}" if g else "-")
        spread = [max(v.values()) - min(v.values()) for v in vs if len(v) > 1]
        print(f"| {s_} | " + " | ".join(cells) + f" | {statistics.fmean(spread) if spread else 0:.2f} |")
    worst = sorted(((min(v.values()), s_, i_, n_) for (s_, i_, n_), v in inst.items()), reverse=True)[:12]
    print("\n### Twelve largest best-of-seeds gaps\n\n| Set | Instance | n | Best gap % |\n|---|---|---|---|")
    for g, s_, i_, n_ in worst:
        print(f"| {s_} | {i_} | {n_} | {g:+.2f} |")
    budget_table(ok, order)
    t = {}
    for r in ok:
        t[r["set"]] = t.get(r["set"], 0.0) + float(r["sec"])
    print(f"\n### Time (sum of the runs; the wall time of the sweep is shorter by the number of tasks)\n\nTotal {sum(t.values()) / 3600:.1f} CPU hours; per set: "
          + ", ".join(f"{k} {v / 3600:.1f} h" for k, v in t.items()))


def cmd_summary(args):
    rows = []
    for pat in args.csv:
        for f in sorted(glob.glob(pat)):
            with open(f) as fh:
                rows += list(csv.DictReader(fh))
    sets = {}
    for r in rows:
        sets.setdefault(r["set"], []).append(r)
    print("| Set | Instances | Runs | Feasible | Best of seeds: mean gap % | Mean of seeds: mean gap % | Best = BKS or below | "
          "Best within 1 % | Worst best-gap % | Mean it/s |")
    print("|---|---|---|---|---|---|---|---|---|---|")
    below = []
    for s, rs in sets.items():
        ok = [r for r in rs if r["cost"] != ""]
        feas = [r for r in ok if r["feasible"] == "1"]
        per = {}
        for r in feas:
            if r["gap_pct"] != "":
                per.setdefault(r["instance"], []).append(float(r["gap_pct"]))
        best = {k: min(v) for k, v in per.items()}
        mean = {k: statistics.fmean(v) for k, v in per.items()}
        speed = [int(r["iterations"]) / float(r["sec"]) for r in feas if float(r["sec"]) > 0]
        eq = sum(1 for g in best.values() if g <= 0.0)
        below += [(s, k, g) for k, g in best.items() if g < 0]
        fmt = lambda v: f"{v:+.2f}" if v is not None else "-"  # noqa: E731
        print(f"| {s} | {len(per)} of {len({r['instance'] for r in rs})} | {len(ok)} | {len(feas)} | "
              f"{fmt(statistics.fmean(best.values()) if best else None)} | "
              f"{fmt(statistics.fmean(mean.values()) if mean else None)} | {eq} | "
              f"{sum(1 for g in best.values() if g <= 1.0)} | {fmt(max(best.values()) if best else None)} | "
              f"{statistics.fmean(speed) if speed else 0:.0f} |")
    errs = [r for r in rows if r["error"]]
    if errs:
        print(f"\n{len(errs)} rows with an error, first: {errs[0]['set']} {errs[0]['instance']}: {errs[0]['error']}")
    if args.detail:
        detail(rows)
    if below:
        print("\nBelow the best-known value (check units and rounding before believing it):")
        for s, k, g in below:
            print(f"  {s} {k}: {g:+.4f} %")


def cmd_compare(args):
    """Compares the costs of an earlier sweep (same budget) with one checkpoint of a run with checkpoints."""
    def load(path):
        with open(path) as fh:
            return {(r["set"], r["instance"], r["seed"]): r for r in csv.DictReader(fh) if r["cost"] != ""}
    ref, new = load(args.reference), load(args.new)
    same, diff, missing = 0, [], 0
    for key, r in new.items():
        if key not in ref:
            missing += 1
            continue
        cp = next((c for c in json.loads(r["checkpoints"] or "[]") if abs(c["c"] - args.checkpoint) < 1e-9), None)
        if cp is None:
            missing += 1
            continue
        old = ref[key]
        cost = "" if cp["cost"] is None else str(cp["cost"])
        if cost == old["cost"] and str(cp["iterations"]) == old["iterations"] and str(cp["feasible"]) == old["feasible"]:
            same += 1
        else:
            diff.append((key, old["cost"], old["iterations"], cost, cp["iterations"]))
    print(f"checkpoint {args.checkpoint:g} iterations per customer: {same + len(diff)} runs compared, {same} identical (cost, "
          f"iterations, feasibility), {len(diff)} different, {missing} of the new file without a counterpart")
    for key, c0, i0, c1, i1 in diff[:10]:
        print(f"  {key[0]} {key[1]} seed {key[2]}: earlier cost {c0} ({i0} iterations), checkpoint {c1} ({i1})")
    sys.exit(1 if diff else 0)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    r = sub.add_parser("run")
    r.add_argument("--instances", required=True, help="clone of github.com/PyVRP/Instances")
    r.add_argument("--native", required=True, help="native_solve binary")
    r.add_argument("--sets", nargs="+", default=list(SETS), choices=list(SETS))
    r.add_argument("--seeds", nargs="+", default=["1"])
    r.add_argument("--iters-per-customer", type=float, default=50.0)
    r.add_argument("--checkpoints-per-customer", type=float, nargs="*", default=[],
                   help="also report the best cost and the seconds at these budgets (at most --iters-per-customer)")
    r.add_argument("--shard", default="0/1")
    r.add_argument("--jobs", type=int, default=1, help="runs in parallel in this process (shards are for schedulers)")
    r.add_argument("--limit", type=int, default=0, help="only this many instances per set, evenly spread over the sizes (quick look)")
    r.add_argument("--timeout", type=int, default=7200, help="seconds per run")
    r.add_argument("--out", required=True)
    s = sub.add_parser("summary")
    s.add_argument("csv", nargs="+")
    s.add_argument("--detail", action="store_true", help="also: size classes, seeds, best of the first k seeds, worst instances, time")
    c = sub.add_parser("compare")
    c.add_argument("reference", help="CSV of an earlier sweep with the budget of the checkpoint")
    c.add_argument("new", help="CSV of a run with checkpoints")
    c.add_argument("--checkpoint", type=float, required=True, help="iterations per customer")
    args = ap.parse_args()
    {"run": cmd_run, "summary": cmd_summary, "compare": cmd_compare}[args.cmd](args)


if __name__ == "__main__":
    main()
