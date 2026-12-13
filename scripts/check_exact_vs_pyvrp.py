#!/usr/bin/env python3
"""Compare the exact optimum of app/assets/exact.js with PyVRP's heuristic on the same (truncated) instance.

The optimum can never be above the heuristic cost (a lower value from PyVRP would mean the exact model is too
restrictive); on small instances the two normally agree.

    python3 -I scripts/check_exact_vs_pyvrp.py DOC.json K OPTIMUM [SECONDS]

DOC.json is an example document (app/examples), K the number of customers (VRPTW) or requests (PDPTW) kept, OPTIMUM the
cost the exact solver reports in the units of the document (the number on the page times its scale).
"""
import json
import sys

import numpy as np
from pyvrp import Model
from pyvrp.stop import MaxRuntime

INT64_MAX = 2**63 - 1
ROUND = {"round": np.round, "dimacs": lambda d: np.trunc(10 * d), "exact": lambda d: np.round(1000 * d)}


def val(v):
    return INT64_MAX if v == "inf" else int(v)


def main():
    doc = json.load(open(sys.argv[1]))
    k, opt = int(sys.argv[2]), float(sys.argv[3])
    secs = float(sys.argv[4]) if len(sys.argv) > 4 else 10
    pd = doc.get("ns", 0) > 0
    nl = 1 + (2 * k if pd else k)
    x, y = np.array(doc["x"][:nl], float), np.array(doc["y"][:nl], float)
    d = ROUND[doc["matrices"]["round"]](np.sqrt((x[:, None] - x[None, :]) ** 2 + (y[:, None] - y[None, :]) ** 2)).astype(int)
    if doc.get("open"):
        d[1:, 0] = 0
    m = Model()
    locs = [m.add_location(x=float(x[i]), y=float(y[i])) for i in range(nl)]
    dep = doc["depot"][0]
    m.add_depot(locs[0], tw_early=val(dep[0]), tw_late=val(dep[1]), service_duration=val(dep[2]))
    v = doc["vehicleTypes"][0]
    m.add_vehicle_type(num_available=val(v[0]), capacity=[doc["capacity"][0][0]], fixed_cost=val(v[3]), tw_early=val(v[4]),
                       tw_late=val(v[5]), unit_distance_cost=val(v[8]), unit_duration_cost=val(v[9]))
    if pd:
        for r in range(k):
            s = doc["shipments"][r]
            m.add_shipment(locs[1 + 2 * r], locs[2 + 2 * r], pickup_tw_early=val(s[0]), pickup_tw_late=val(s[1]),
                           pickup_service_duration=val(s[2]), delivery_tw_early=val(s[3]), delivery_tw_late=val(s[4]),
                           delivery_service_duration=val(s[5]), amount=[val(s[6])])
    else:
        for c in range(k):
            sv, e, l = doc["client"][c]
            m.add_client(locs[1 + c], delivery=[doc["delivery"][c][0]], service_duration=val(sv), tw_early=val(e),
                         tw_late=val(l))
    for i in range(nl):
        for j in range(nl):
            if i != j:
                m.add_edge(locs[i], locs[j], distance=int(d[i, j]), duration=int(d[i, j]))
    res = m.solve(stop=MaxRuntime(secs), seed=1, display=False)
    best = res.cost() if res.is_feasible() else None
    print(f"{sys.argv[1]} k={k}: exact {opt:.0f}  PyVRP {best}  routes {res.best.num_routes() if best is not None else '-'}")
    if best is not None and best + 1e-6 < opt:
        print("PROBLEM: the heuristic beats the 'optimum'")
        sys.exit(1)


if __name__ == "__main__":
    main()
