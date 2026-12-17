#!/usr/bin/env python3
"""Statistics over seeds for runs with checkpoints (benchmark_sets.py run --checkpoints-per-customer ...).

Reads one or more result files (patterns allowed) and prints, for every set and every checkpoint (budget in
iterations per customer), one Markdown table:

* Single run: the gap to the best-known value (BKS) of one run, averaged over the instances. The set mean is computed
  for every seed separately; the table gives the mean of these numbers over the seeds and their standard deviation
  (sample, n-1). This is what one run of the whole set delivers and how much it changes from seed to seed.
* Within-instance sd: the sample standard deviation over the seeds of the gap of one instance, averaged over the
  instances (percentage points). It measures how much one instance changes from seed to seed.
* Best of the first N seeds and best of all seeds: the lowest gap of the seeds of an instance, averaged over the
  instances. This is a multi-start result (N or K runs), not the result of one run.
* Best = BKS: instances whose best of all seeds is at or below the BKS.

Only instances with a feasible result of every expected seed at that checkpoint are counted ("complete"); the table
says how many instances that is, so all means rest on the same seeds. Rows with an error and runs without a feasible
value make an instance incomplete (so does a checkpoint that coincides with another one on a tiny instance: budgets
below 1,000 iterations are raised to 1,000 and recorded once; this does not occur for 50 iterations per customer or more). The seeds are those given with --seeds (e.g. 1-10), by default every seed found.
Results of the same instance and seed in several files are used once; if their costs differ, a warning is printed
(the engine is deterministic for one instance, seed and iteration count, so a difference means different software).

This script only reads files; it does not change anything in the runner or in running jobs.
"""
import argparse
import csv
import glob
import json
import statistics
import sys

SET_ORDER = ["CVRP", "HFVRP", "VRPB", "VRPTW-Solomon", "VRPTW-GH1000", "MDVRPTW", "PDPTW-Li100", "PDPTW-Li200",
             "PDPTW-Li400", "PDPTW-Li600", "PDPTW-Li800", "PCVRPTW", "MTVRPTWR", "SDVRPTW", "GVRP"]


def parse_seeds(text):
    out = []
    for part in text.split(","):
        if "-" in part:
            lo, hi = part.split("-")
            out += range(int(lo), int(hi) + 1)
        else:
            out.append(int(part))
    return sorted(set(out))


def load(patterns):
    """-> runs {(set, instance, seed): {c: (gap, sec, cost)}}, seen {set: {instance}}, info."""
    runs, seen, info = {}, {}, {"files": [], "rows": 0, "errors": 0, "dup": 0, "conflict": 0, "nocp": 0}
    for pat in patterns:
        for f in sorted(glob.glob(pat)):
            info["files"].append(f)
            with open(f, newline="") as fh:
                for r in csv.DictReader(fh):
                    info["rows"] += 1
                    seen.setdefault(r["set"], set()).add(r["instance"])
                    if r.get("error"):
                        info["errors"] += 1
                        continue
                    if not r.get("checkpoints"):
                        info["nocp"] += 1
                        continue
                    key = (r["set"], r["instance"], int(r["seed"]))
                    cps = {}
                    for cp in json.loads(r["checkpoints"]):
                        if cp.get("feasible") == 1 and cp.get("gap_pct") is not None:
                            cps[round(float(cp["c"]), 6)] = (float(cp["gap_pct"]), float(cp["sec"]), cp["cost"])
                    if key in runs:
                        info["dup"] += 1
                        old = runs[key]
                        if {c: v[2] for c, v in old.items()} != {c: v[2] for c, v in cps.items()}:
                            info["conflict"] += 1
                        continue
                    runs[key] = cps
    return runs, seen, info


def compute(per_inst, total, seeds, c, first):
    """per_inst: {instance: {seed: {c: (gap, sec, cost)}}}; total: number of instances seen."""
    comp = [[bys[s][c] for s in seeds] for bys in per_inst.values() if all(s in bys and c in bys[s] for s in seeds)]
    res = {"total": total, "complete": len(comp)}
    if not comp:
        return res
    K = len(seeds)
    per_seed = [statistics.fmean(row[j][0] for row in comp) for j in range(K)]
    res["mean"] = statistics.fmean(per_seed)
    res["sd_set"] = statistics.stdev(per_seed) if K > 1 else None
    res["sd_inst"] = statistics.fmean(statistics.stdev(g for g, _, _ in row) for row in comp) if K > 1 else None
    res["best_all"] = statistics.fmean(min(g for g, _, _ in row) for row in comp)
    res["best_first"] = (statistics.fmean(min(g for g, _, _ in row[:first]) for row in comp)
                         if K > first else None)
    res["at_bks"] = sum(1 for row in comp if min(g for g, _, _ in row) <= 0.0)
    res["sec"] = statistics.fmean(sec for row in comp for _, sec, _ in row)
    return res


def fmt(v, plus=True, nd=2):
    if v is None:
        return "-"
    return f"{v:+.{nd}f}" if plus else f"{v:.{nd}f}"


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("files", nargs="+", help="result files or patterns, e.g. 'work/runs/*/results-*.csv'")
    ap.add_argument("--seeds", help="expected seeds, e.g. 1-10 or 1,2,5 (default: every seed found)")
    ap.add_argument("--checkpoint", type=float, nargs="*", help="checkpoints (iterations per customer) to report; default all")
    ap.add_argument("--first", type=int, default=5, help="also report the best of the first N seeds (default 5)")
    ap.add_argument("--csv-out", help="also write the numbers as a CSV file")
    args = ap.parse_args()

    runs, seen, info = load(args.files)
    if not runs:
        sys.exit("no runs with checkpoints found in: " + " ".join(args.files))
    found = sorted({k[2] for k in runs})
    seeds = parse_seeds(args.seeds) if args.seeds else found
    cs = sorted({c for v in runs.values() for c in v})
    if args.checkpoint:
        cs = [c for c in cs if any(abs(c - x) < 1e-6 for x in args.checkpoint)]
    K = len(seeds)
    print(f"Read {len(info['files'])} files, {info['rows']} rows ({len(runs)} distinct runs with checkpoints, {info['errors']} rows with an error, "
          f"{info['nocp']} rows without checkpoints); seeds found {found}, seeds used {seeds} (K={K}).")
    if info["dup"]:
        print(f"{info['dup']} runs appear more than once; used once. " +
              (f"WARNING: {info['conflict']} of them differ in cost: results of different software?" if info["conflict"] else "Their costs are identical."))
    if K < 2:
        print("Only one seed: the standard deviations are not defined.")

    by_set = {}
    for (s, i, seed), cps in runs.items():
        by_set.setdefault(s, {}).setdefault(i, {})[seed] = cps
    order = [s for s in SET_ORDER if s in by_set] + sorted(s for s in by_set if s not in SET_ORDER)
    out_rows = []
    for c in cs:
        print(f"\n### Checkpoint {c:g} iterations per customer: gap % to the BKS over {K} seeds\n")
        first = args.first
        print("| Set | Instances (complete of seen) | Single run: mean gap % (sd of the set mean over seeds) | Within-instance sd (pp) | "
              f"Best of first {first} seeds | Best of all {K} seeds | Best = BKS or below | Mean s per run |")
        print("|---|---|---|---|---|---|---|---|")
        pooled, pooled_total = {}, 0
        for s in order + ["All sets (instance-weighted)"]:
            if s in by_set:
                per_inst, total = by_set[s], len(seen[s])
                pooled.update({(s, i): v for i, v in per_inst.items()})
                pooled_total += total
            else:
                per_inst, total = pooled, pooled_total
            r = compute(per_inst, total, seeds, c, first)
            if not r["complete"]:
                print(f"| {s} | 0 of {total} | - | - | - | - | - | - |")
            else:
                sd = f" ± {r['sd_set']:.2f}" if r["sd_set"] is not None else ""
                print(f"| {s} | {r['complete']} of {total} | {fmt(r['mean'])}{sd} | {fmt(r['sd_inst'], False)} | "
                      f"{fmt(r['best_first'])} | {fmt(r['best_all'])} | {r['at_bks']} | {r['sec']:.{0 if r['sec'] >= 10 else 1}f} |")
            out_rows.append({"set": s, "checkpoint": c, "seeds": K, "instances_seen": total, "instances_complete": r["complete"],
                             "mean_gap": r.get("mean"), "sd_of_set_mean": r.get("sd_set"), "within_instance_sd": r.get("sd_inst"),
                             f"best_of_first_{first}": r.get("best_first"), "best_of_all": r.get("best_all"),
                             "best_at_or_below_bks": r.get("at_bks"), "mean_sec_per_run": r.get("sec")})
    if args.csv_out:
        with open(args.csv_out, "w", newline="") as fh:
            w = csv.DictWriter(fh, fieldnames=list(out_rows[0]))
            w.writeheader()
            w.writerows(out_rows)
        print(f"\nWrote {args.csv_out}.")


if __name__ == "__main__":
    main()
