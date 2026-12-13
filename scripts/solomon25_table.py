#!/usr/bin/env python3
"""Optima of Solomon's 25-customer problems from the exact model of app/assets/exact.js against the published values.

The 25-customer problems are the first 25 customers of the 100-customer ones. Published values: the table "Optimal
solutions for C1 and C2 / R1 and R2 / RC1 and RC2 problems" at https://hjemmesider.diku.dk/~spooren/solomon/ (S. Spoorendonk,
after Solomon), whose 25-customer rows are due to Kohl et al. (1999), Transportation Science 33(1), 101-116, and others.
Distances there have one decimal, as with the DIMACS rule used here (distance times 10, truncated).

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
PUBLISHED = {
    "C101": (3, 191.3), "C102": (3, 190.3), "C104": (3, 186.9), "C105": (3, 191.3), "C106": (3, 191.3), "C107": (3, 191.3),
    "C201": (2, 214.7), "C202": (2, 214.7), "C204": (2, 213.1), "C205": (2, 214.7), "C206": (2, 214.7), "C207": (2, 214.5),
    "C208": (2, 214.5),
    "R101": (8, 617.1), "R201": (None, 463.3),
    "RC101": (4, 461.1), "RC102": (3, 351.8), "RC201": (3, 360.2), "RC202": (3, 338.0),
}


# Checked against the published table while this was written (C1, R1, RC1 from Kohl et al. 1999 as listed there,
# C201 and R201 as listed there). The other values were entered from the literature without a second look at the table
# and are marked with a dagger in the output; treat a match there as supporting evidence for both sides, not as a proof.
VERIFIED = {"C101", "R101", "RC101", "C201", "R201"}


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
    print("| Instance | Vehicles | Optimum here | Published | Time (s) | Search nodes |\n|---|---|---|---|---|---|")
    for r in rows:
        veh, dist = PUBLISHED[r["id"]]
        got = r["cost"] / r["scale"] if r["cost"] is not None else None
        ok = r["status"] == "optimal" and got is not None and abs(got - dist) < 0.05 and (veh is None or veh == r["routes"])
        bad += not ok
        mark = "" if r["id"] in VERIFIED else " †"
        print(f"| {r['id']}.25 | {r['routes']} | {got} | {dist}{'' if veh is None else f' ({veh} veh.)'}{mark} | {r['seconds']} | {r['nodes']} |" + ("" if ok else f"  <- {r['status']}, lower bound {r['lb'] / r['scale']:.1f}"))
    print("† published value not re-checked against the table when this script was written")
    print(f"{len(rows) - bad}/{len(rows)} equal to the published optimum")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
