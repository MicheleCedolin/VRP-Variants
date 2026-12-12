"""Convert benchmark instances to the JSON the browser app loads (app/examples/*.json).

Reading and rounding are done by PyVRP's own reader, so the app solves exactly the
problem PyVRP reads. When the distance and duration matrices equal the Euclidean
formula of the stated rounding rule (verified here with the same IEEE operations the
browser uses: sqrt(dx*dx + dy*dy), then round or truncate after scaling), only the
coordinates are stored; otherwise the matrices are stored explicitly.

    python3 -I scripts/export_examples.py --out app/examples
"""
import argparse
import json
import os

import numpy as np
import pyvrp
import vrplib

INT64_MAX = 2**63 - 1

# id, file, rounding, variant, display name, size note, reference, doi, best-known cost (same units) or None
EXAMPLES = [
    ("X-n101-k25", "{inst}/CVRP/X-n101-k25.vrp", "round", "CVRP",
     "X-n101-k25 (100 customers)",
     "Uchoa, E. et al. (2017). New benchmark instances for the capacitated vehicle routing problem. "
     "European Journal of Operational Research 257(3), 845-858.",
     "10.1016/j.ejor.2016.08.012", 27591),
    ("RC208", "{tests}/RC208.vrp", "dimacs", "VRPTW",
     "Solomon RC208 (100 customers, time windows)",
     "Solomon, M. M. (1987). Algorithms for the vehicle routing and scheduling problems with time window "
     "constraints. Operations Research 35(2), 254-265.",
     "10.1287/opre.35.2.254", 7761),
    ("PR11A", "{inst}/MDVRPTW/PR11A.vrp", "dimacs", "MDVRPTW",
     "PR11A (360 customers, 4 depots, time windows)",
     "Vidal, T. et al. (2013). A hybrid genetic algorithm with adaptive diversity management for a large "
     "class of vehicle routing problems with time-windows. Computers & Operations Research 40(1), 475-489.",
     "10.1016/j.cor.2012.07.018", None),
    ("X101-FSMFD", "{inst}/HFVRP/X101-FSMFD.vrp", "round", "HFVRP",
     "X101-FSMFD (100 customers, heterogeneous fleet)",
     "Pessoa, A. et al. (2018). A generic exact solver for vehicle routing and related problems. "
     "Heterogeneous fleet instances built on the X set of Uchoa et al. (2017).",
     "10.1016/j.ejor.2018.05.001", None),
]


def num(v):
    v = int(v)
    return "inf" if v >= INT64_MAX else v


def formula(x, y, rounding):
    """The browser computes exactly this: sqrt(dx*dx + dy*dy) on the raw coordinates, then
    round (nearest) or, for DIMACS, scale by 10 and truncate."""
    d = np.sqrt((x[:, None] - x[None, :]) ** 2 + (y[:, None] - y[None, :]) ** 2)
    if rounding == "round":
        return np.round(d)
    if rounding == "dimacs":
        return np.trunc(10 * d)
    raise ValueError(rounding)


def convert(spec, roots):
    ex_id, path, rounding, variant, name, ref, doi, bks = spec
    data = pyvrp.read(path.format(**roots), round_func=rounding)
    assert data.num_profiles == 1 and not data.num_groups and not data.num_shipments
    nd, nc, dims = data.num_depots, data.num_clients, data.num_load_dimensions

    # PyVRP stores rounded coordinates; the distances were computed from the raw ones.
    raw = np.asarray(vrplib.read_instance(path.format(**roots))["node_coord"], dtype=float)
    x, y = raw[:, 0].copy(), raw[:, 1].copy()
    assert len(x) == nd + nc
    dist = np.asarray(data.distance_matrix(0))
    dur = np.asarray(data.duration_matrix(0))

    f = formula(x, y, rounding)
    if np.array_equal(f, dist) and np.array_equal(f, dur):
        matrices = {"formula": "euclid", "round": rounding}
    else:
        matrices = {"dist": dist.reshape(-1).tolist(), "dur": dur.reshape(-1).tolist()}
        # keep the map faithful: use the coordinates PyVRP stored
        x = np.array([loc.x for loc in data.locations()], dtype=float)
        y = np.array([loc.y for loc in data.locations()], dtype=float)

    doc = {
        "id": ex_id, "name": name, "variant": variant, "reference": ref, "doi": doi,
        "scale": 10 if rounding == "dimacs" else 1, "rounding": rounding, "bks": bks,
        "nd": nd, "nc": nc, "dims": dims,
        "x": x.tolist(), "y": y.tolist(),
        "depot": [[num(d.tw_early), num(d.tw_late), num(d.service_duration)] for d in data.depots()],
        "client": [[num(c.service_duration), num(c.tw_early), num(c.tw_late)] for c in data.clients()],
        "delivery": [[int(v) for v in c.delivery] for c in data.clients()],
        "pickup": [[int(v) for v in c.pickup] for c in data.clients()],
        "vehicleTypes": [[num(v.num_available), v.start_depot, v.end_depot, num(v.fixed_cost),
                          num(v.tw_early), num(v.tw_late), num(v.shift_duration), num(v.max_distance),
                          num(v.unit_distance_cost), num(v.unit_duration_cost)]
                         for v in data.vehicle_types()],
        "capacity": [[int(c) for c in v.capacity] for v in data.vehicle_types()],
        "matrices": matrices,
    }
    return doc


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    ap.add_argument("--instances", default="instances-src", help="checkout of PyVRP/Instances")
    ap.add_argument("--tests", default="pyvrp-src/tests/data", help="tests/data of the pinned PyVRP")
    args = ap.parse_args()
    roots = {"inst": args.instances, "tests": args.tests}

    os.makedirs(args.out, exist_ok=True)
    index = []
    for spec in EXAMPLES:
        doc = convert(spec, roots)
        with open(os.path.join(args.out, doc["id"] + ".json"), "w") as fh:
            json.dump(doc, fh, separators=(",", ":"))
        index.append({k: doc[k] for k in ("id", "name", "variant", "reference", "doi", "scale", "bks")}
                     | {"clients": doc["nc"], "depots": doc["nd"], "vehicleTypes": len(doc["vehicleTypes"]),
                        "file": doc["id"] + ".json", "bytes": os.path.getsize(os.path.join(args.out, doc["id"] + ".json")),
                        "matrices": "formula" if "formula" in doc["matrices"] else "explicit"})
        print(index[-1]["id"], index[-1]["matrices"], index[-1]["bytes"], "bytes")
    with open(os.path.join(args.out, "index.json"), "w") as fh:
        json.dump(index, fh, indent=1)


if __name__ == "__main__":
    main()
