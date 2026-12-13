"""Latency (sum of arrival times, CCVRP) helpers: instance files of the CCVRP repository -> app documents and the
text format of the engine in wasm/latency (the GRASP + RVND solver of the LLRP repository).

    python3 -I scripts/latency_tools.py inst FILE.vrp K NAME [BKS]     # engine instance text on stdout
    python3 -I scripts/latency_tools.py flags                          # the engine's flags, as the app uses them

The conventions are those of the CCVRP literature (see MicheleCedolin/CCVRP, data/README.md): the objective is the sum
of the arrival times at the customers, every vehicle leaves the depot at time 0, the return leg is not counted, at
most K routes, capacity Q per route, real (unrounded) Euclidean distances, service times and duration limits ignored.
"""
import sys

import vrplib

# The configuration found by irace for the LLRP study (Latency-Location-Routing-Problem/cpp/irace/best.flags, configuration
# 267). wasm/latency and app/assets/model.js (LATENCY_FLAGS) use the same string; test_latency.py checks that they agree.
LATENCY_FLAGS = ("--ops relocate,oropt2,swap11,swap21,2optstar,swapstar,dexch,rdepot,ds --so --rcl 8 --it-div 9 --it-int 5 "
                 "--select first --order random --so-win-up 6 --so-win-down 4 --so-f1 1.5636 --so-f2 2.068 "
                 "--beta0-scale 1.1026 --ils 10")


def num(v):
    """Shortest text of a number, no trailing '.0' (the same text JavaScript's String() gives)."""
    v = float(v)
    return str(int(v)) if v == int(v) else repr(v)


def read_ccvrp(path):
    """Single-depot CVRPLIB file -> dict(name, depot=(x, y), customers=[(x, y, demand)], capacity)."""
    d = vrplib.read_instance(path)
    dep = int(d["depot"][0])
    coords, dem = d["node_coord"], d["demand"]
    return {
        "name": d["name"], "capacity": float(d["capacity"]), "depot": (float(coords[dep][0]), float(coords[dep][1])),
        "customers": [(float(coords[i][0]), float(coords[i][1]), float(dem[i])) for i in range(len(coords)) if i != dep],
    }


def inst_text(inst, vehicles, name=None, bks=0):
    """The text the engine reads (wasm/latency/llrp_fast.cpp read_instance); one depot, all customers, at most `vehicles` routes."""
    out = ["LLRP_INSTANCE 1", f"name {name or inst['name']}", f"n {len(inst['customers'])}", "m 1",
           f"Q {num(inst['capacity'])}", f"Nv {vehicles}", "Ng 1", f"bks {num(bks)}", "depots",
           f"{num(inst['depot'][0])} {num(inst['depot'][1])}", "customers"]
    out += [f"{num(x)} {num(y)} {num(q)}" for x, y, q in inst["customers"]]
    return "\n".join(out) + "\n"


def doc_from_ccvrp(inst, vehicles, ident, display, reference, doi, bks):
    """The JSON document of the browser app (app/examples/*.json) for a latency instance. Costs are in thousandths, as
    for the pickup-and-delivery instances ("exact" rounding), so the best-known value 2230.35 is stored as 2230350."""
    n = len(inst["customers"])
    xs = [inst["depot"][0]] + [c[0] for c in inst["customers"]]
    ys = [inst["depot"][1]] + [c[1] for c in inst["customers"]]
    doc = {
        "id": ident, "name": display, "variant": "Latency (CCVRP)", "reference": reference, "doi": doi,
        "scale": 1000, "rounding": "exact", "bks": round(bks * 1000) if bks else None,
        "latency": True, "nd": 1, "nc": n, "dims": 1,
        "x": [int(v) if v == int(v) else v for v in xs], "y": [int(v) if v == int(v) else v for v in ys],
        "depot": [[0, "inf", 0]], "client": [[0, 0, "inf"]] * n,
        "delivery": [[int(c[2])] for c in inst["customers"]], "pickup": [[0]] * n,
        "vehicleTypes": [[vehicles, 0, 0, 0, 0, "inf", "inf", "inf", 1, 0]],
        "capacity": [[int(inst["capacity"])]],
        "matrices": {"formula": "euclid", "round": "exact"},
    }
    assert all(c[2] == int(c[2]) for c in inst["customers"]) and inst["capacity"] == int(inst["capacity"])
    return doc


if __name__ == "__main__":
    if len(sys.argv) == 2 and sys.argv[1] == "flags":
        print(LATENCY_FLAGS)
    elif len(sys.argv) >= 5 and sys.argv[1] == "inst":
        sys.stdout.write(inst_text(read_ccvrp(sys.argv[2]), int(sys.argv[3]), sys.argv[4], float(sys.argv[5]) if len(sys.argv) > 5 else 0))
    else:
        sys.exit(__doc__)
