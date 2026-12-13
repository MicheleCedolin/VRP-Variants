#!/usr/bin/env python3
"""Optima of Solomon's 25-customer problems from the exact model of app/assets/exact.js against the published values.

The 25-customer problems are the first 25 customers of the 100-customer ones. Published values: Kohl et al. (1999), Transportation
Science 33(1), 101-116, Tables II-IV (set 1) and Kallehauge, Larsen, Madsen and Solomon (2005), chapter 3 of Column Generation,
Tables 3.4-3.6 (set 2); each row below names its table. Distances there have one decimal, as with the DIMACS rule used here
(distance times 10, truncated).

    python3 -I scripts/solomon25_table.py --instances PyVRP/instances --app app [--seconds 60]
"""
import argparse
import json
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import export_examples as ee  # noqa: E402

# instance: (published vehicles or None, published distance)
KOHL = "Kohl et al. 1999, Table "
KALLEHAUGE = "Kallehauge et al. 2005, Table "
PUBLISHED = {
    "C101": (3, 191.3, KOHL + "III"), "C102": (3, 190.3, KOHL + "III"), "C104": (3, 186.9, KOHL + "III"),
    "C105": (3, 191.3, KOHL + "III"), "C106": (3, 191.3, KOHL + "III"), "C107": (3, 191.3, KOHL + "III"),
    "C201": (2, 214.7, KALLEHAUGE + "3.5"), "C202": (2, 214.7, KALLEHAUGE + "3.5"), "C204": (1, 213.1, KALLEHAUGE + "3.5"),
    "C205": (2, 214.7, KALLEHAUGE + "3.5"), "C206": (2, 214.7, KALLEHAUGE + "3.5"), "C207": (2, 214.5, KALLEHAUGE + "3.5"),
    "C208": (2, 214.5, KALLEHAUGE + "3.5"),
    "R101": (8, 617.1, KOHL + "II"), "R201": (4, 463.3, KALLEHAUGE + "3.4"),
    "RC101": (4, 461.1, KOHL + "IV"), "RC102": (3, 351.8, KOHL + "IV"),
    "RC201": (3, 360.2, KALLEHAUGE + "3.6"), "RC202": (3, 338.0, KALLEHAUGE + "3.6"),
}
# All 19 values and vehicle counts were read from these tables (the two papers' PDFs). A search with PyVRP on the same
# 25 customers (2.5 s each, DIMACS rounding) returned the same distance and the same number of routes for every one of them.


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--instances", required=True)
    ap.add_argument("--app", default="app")
    ap.add_argument("--seconds", default="60")
    a = ap.parse_args()
    roots = {"inst": a.instances, "tests": ""}
    with tempfile.TemporaryDirectory() as tmp:
        for name in PUBLISHED:
            spec = (name, "{inst}/VRPTW/Solomon/%s.vrp" % name, "dimacs", "VRPTW", name, "", "", None, 25)
            (Path(tmp) / f"{name}.json").write_text(json.dumps(ee.convert(spec, roots), separators=(",", ":")))
        out = subprocess.run(["node", str(Path(__file__).resolve().parents[1] / "wasm/test/solomon25.mjs"), a.app, tmp, a.seconds],
                             check=True, capture_output=True, text=True).stdout
    rows = [json.loads(line) for line in out.splitlines() if line.startswith("{")]
    bad = 0
    print("| Instance | Vehicles | Optimum here | Published | Source | Time (s) | Search nodes |\n|---|---|---|---|---|---|---|")
    for r in rows:
        veh, dist, source = PUBLISHED[r["id"]]
        got = r["cost"] / r["scale"] if r["cost"] is not None else None
        ok = r["status"] == "optimal" and got is not None and abs(got - dist) < 0.05 and veh == r["routes"]
        bad += not ok
        print(f"| {r['id']}.25 | {r['routes']} | {got} | {dist} ({veh} veh.) | {source} | {r['seconds']} | {r['nodes']} |" + ("" if ok else f"  <- {r['status']}, lower bound {r['lb'] / r['scale']:.1f}"))
    print(f"{len(rows) - bad}/{len(rows)} equal to the published optimum")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
