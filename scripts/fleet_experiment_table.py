#!/usr/bin/env python3
"""Markdown table of the fleet-size experiment (docs/ovrp-fleet-experiment.md) from the JSON files written by
scripts/ovrp_benchmark.py --out, one per configuration and seed, named <mode>_<m-scale>_s<seed>.json:

    python3 -I scripts/fleet_experiment_table.py DIR
"""
import json
import sys
from pathlib import Path

CONFIGS = [
    ("fleet-first", "1", "Fewer vehicles first, M as in the app"),
    ("fleet-first", "0.05", "Fewer vehicles first, M x 0.05"),
    ("cap", "1", "Fleet of the literature as a hard limit, no M"),
    ("two-stage", "1", "Two-stage: 30 % fewer vehicles first, then that fleet as a limit"),
]
ORDER = ["p05", "p07", "p10", "p13", "pr03", "pr07"]


def main(d):
    d = Path(d)
    print("| Configuration | " + " | ".join(ORDER) + " | fleet = best known | mean gap, equal fleet | run time (s) |")
    print("|---|" + "---|" * (len(ORDER) + 3))
    for mode, ms, label in CONFIGS:
        rows = {}
        for seed in (1, 2):
            f = d / f"{mode}_{ms}_s{seed}.json"
            if f.exists():
                for r in json.loads(f.read_text()):
                    rows.setdefault(r["instance"], []).append(r)
        cells, equal, gaps, times = [], 0, [], []
        total = 0
        for inst in ORDER:
            parts = []
            for r in rows.get(inst, []):
                total += 1
                times.append(r["seconds"])
                if not r["feasible"]:
                    parts.append("none")
                    continue
                star = "" if r["fleet"] == r["fleet_bks"] else "*"
                parts.append(f"{r['gap_pct']:+.1f}{star}")
                if r["fleet"] == r["fleet_bks"]:
                    equal += 1
                    gaps.append(r["gap_pct"])
            cells.append(" / ".join(parts))
        mean = f"{sum(gaps) / len(gaps):+.2f}" if gaps else "-"
        span = f"{min(times):.0f} to {max(times):.0f}, mean {sum(times) / len(times):.0f}" if times else "-"
        print(f"| {label} (`--mode {mode} --m-scale {ms}`) | " + " | ".join(cells) + f" | {equal} of {total} | {mean} | {span} |")
    print("\nGap = distance above the best known distance, in % (seed 1 / seed 2). * = more or fewer vehicles than the best known fleet; the distance is then not comparable.")


if __name__ == "__main__":
    main(sys.argv[1])
