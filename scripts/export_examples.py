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
import sys

import pyvrp
import vrplib

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from export_instance import PROFILE_BLOCK, spd_pickups  # noqa: E402
from latency_tools import doc_from_ccvrp, read_ccvrp  # noqa: E402

INT64_MAX = 2**63 - 1

# id, file, rounding, variant, display name, reference, doi, best-known cost (same units) or None
# and optionally the number of customers (or requests) to keep: the first ones, as in Solomon's 25-customer
# problems (https://www.sintef.no/projectweb/top/vrptw/25-customers/). These small ones are for the exact solver.
# A tenth element, the seed of export_instance.spd_pickups, gives every customer a pickup too (VRPSPD): such
# examples are generated here, they are not instances of the literature.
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
     "Vidal, T., Crainic, T. G., Gendreau, M. and Prins, C. (2013). A hybrid genetic algorithm with adaptive diversity management for a large "
     "class of vehicle routing problems with time-windows. Computers & Operations Research 40(1), 475-489.",
     "10.1016/j.cor.2012.07.018", None),
    ("X101-FSMFD", "{inst}/HFVRP/X101-FSMFD.vrp", "round", "HFVRP",
     "X101-FSMFD (100 customers, heterogeneous fleet)",
     "Pessoa, A. et al. (2018). A generic exact solver for vehicle routing and related problems. "
     "Heterogeneous fleet instances built on the X set of Uchoa et al. (2017).",
     "10.1016/j.ejor.2018.05.001", None),
    ("lc101", "{inst}/PDPTW/Li100/lc101.vrp", "exact", "PDPTW",
     "Li and Lim lc101 (53 pickup-and-delivery requests, time windows)",
     "Li, H. and Lim, A. (2003). A metaheuristic for the pickup and delivery problem with time windows. "
     "International Journal on Artificial Intelligence Tools 12(2), 173-186. Instance as distributed with the "
     "PyVRP benchmark instances; distances scaled by 1000.",
     "", 828937),
    ("X-n101-50-k13", "{tests}/X-n101-50-k13.vrp", "round", "VRPB",
     "X-n101-50-k13 (100 customers, backhauls)",
     "Queiroga, E., Frota, Y., Sadykov, R., Subramanian, A., Uchoa, E. and Vidal, T. (2020). On the exact solution of vehicle routing problems with backhauls. "
     "European Journal of Operational Research 287(1), 76-89. Built on the X set of Uchoa et al. (2017). The best-known "
     "value is the optimum proved by Queiroga et al. (2020).",
     "10.1016/j.ejor.2020.04.047", 19033),
    ("C101-25", "{inst}/VRPTW/Solomon/C101.vrp", "dimacs", "VRPTW",
     "Solomon C101, first 25 customers (time windows, solved exactly)",
     "Solomon, M. M. (1987). Algorithms for the vehicle routing and scheduling problems with time window "
     "constraints. Operations Research 35(2), 254-265. The first 25 customers, the 25-customer problem solved to "
     "optimality by Kohl, N. et al. (1999), Transportation Science 33(1), 101-116: 3 vehicles, distance 191.3.",
     "10.1287/opre.35.2.254", 1913, 25),
    ("R101-25", "{inst}/VRPTW/Solomon/R101.vrp", "dimacs", "VRPTW",
     "Solomon R101, first 25 customers (time windows, solved exactly)",
     "Solomon, M. M. (1987). Algorithms for the vehicle routing and scheduling problems with time window "
     "constraints. Operations Research 35(2), 254-265. The first 25 customers, the 25-customer problem solved to "
     "optimality by Kohl, N. et al. (1999), Transportation Science 33(1), 101-116: 8 vehicles, distance 617.1.",
     "10.1287/opre.35.2.254", 6171, 25),
    ("RC101-25", "{inst}/VRPTW/Solomon/RC101.vrp", "dimacs", "VRPTW",
     "Solomon RC101, first 25 customers (time windows, solved exactly)",
     "Solomon, M. M. (1987). Algorithms for the vehicle routing and scheduling problems with time window "
     "constraints. Operations Research 35(2), 254-265. The first 25 customers, the 25-customer problem solved to "
     "optimality by Kohl, N. et al. (1999), Transportation Science 33(1), 101-116: 4 vehicles, distance 461.1.",
     "10.1287/opre.35.2.254", 4611, 25),
    ("RC208-10", "{inst}/VRPTW/Solomon/RC208.vrp", "dimacs", "VRPTW",
     "Solomon RC208, first 10 customers (wide time windows, harder for the exact solver)",
     "Solomon, M. M. (1987). Algorithms for the vehicle routing and scheduling problems with time window "
     "constraints. Operations Research 35(2), 254-265. Only the first 10 customers: with a wide horizon the "
     "exact model needs many more search nodes than on C101 or R101.",
     "10.1287/opre.35.2.254", None, 10),
    ("lc101-25", "{inst}/PDPTW/Li100/lc101.vrp", "exact", "PDPTW",
     "Li and Lim lc101, first 25 requests (pickup and delivery, time windows, solved exactly)",
     "Li, H. and Lim, A. (2003). A metaheuristic for the pickup and delivery problem with time windows. "
     "International Journal on Artificial Intelligence Tools 12(2), 173-186. The first 25 requests of lc101, "
     "distances scaled by 1000.",
     "", None, 25),
    ("X-n101-k25-SPD", "{inst}/CVRP/X-n101-k25.vrp", "round", "VRPSPD",
     "X-n101-k25 with pickups (100 customers, simultaneous pickup and delivery)",
     "Generated for this app, not an instance of the literature: the customers and deliveries of X-n101-k25 "
     "(Uchoa, E. et al. 2017, European Journal of Operational Research 257(3), 845-858), and for every customer a "
     "pickup of round((0.5 + r) times its delivery), r drawn uniformly from [0, 1) with numpy default_rng(1). The "
     "pickup rule is the one of the random instances of Dethloff, J. (2001), OR Spektrum 23(1), 79-96 (pickup = "
     "(0.5 + r) times the delivery, r uniform on [0, 1]); the customers, deliveries, capacity and rounding are those "
     "of X-n101-k25, so the instance is not one of Dethloff's. The problem is the VRP with simultaneous delivery "
     "and pick-up. No best-known value exists.",
     "", None, None, 1),
    ("C1_10_1", "{inst}/PCVRPTW/C1_10_1.vrp", "dimacs", "PCVRPTW",
     "C1_10_1 (1000 customers, optional with prizes, time windows)",
     "Prize-collecting instance of the PyVRP benchmark instances, based on the GH1000 instances (Gehring and "
     "Homberger). The prize of a customer is max(h q, 1), q its demand and h drawn uniformly from [0.75, 2.25], "
     "the procedure of Bulhoes, T., Ha, M. H., Martinelli, R. and Vidal, T. (2018), European Journal of Operational Research 265(2), 544-558; see also "
     "Stenger, A., Schneider, M. and Goeke, D. (2013), EURO Journal on Transportation and Logistics 2(1-2), 57-87 (their "
     "model also has a minimum demand for the own fleet and a non-linear subcontracting cost, which are not modelled "
     "here). The objective is the "
     "distance plus the prizes of the customers that are not visited; the best-known value is the one listed with "
     "the instance.",
     "10.1007/s13676-013-0022-4", 245391),
    ("C201R0.25", "{inst}/MTVRPTWR/C201R0.25.vrp", "dimacs", "MTVRPTWR",
     "C201R0.25 (100 customers, several trips per vehicle, release times)",
     "Multi-trip VRP with time windows and release dates instance of the PyVRP benchmark instances, from Yang, Y. "
     "(2023), Transportation Science 57(1), 230-251, and Yang, Y. (2025), Operations Research 73(3), 1184-1207. It is based on "
     "Solomon's C201 with another number of vehicles and another capacity; a vehicle may return to the depot to "
     "reload, and the release times were generated following Cattaruzza, D., Absi, N. and Feillet, D. (2016), "
     "Transportation Science 50(2), 676-693. The best-known value is the one listed with the instance.",
     "10.1287/trsc.2015.0608", 15006),
    ("PR01-SD", "{inst}/SDVRPTW/PR01.vrp", "exact", "SDVRPTW",
     "PR01 (48 customers, site-dependent vehicles, time windows)",
     "Cordeau, J.-F. and Laporte, G. (2001). A tabu search algorithm for the site dependent vehicle routing problem "
     "with time windows. INFOR 39(3), 292-298. Instance as distributed with the PyVRP benchmark instances (its file "
     "states that it is based on that paper): four vehicle types, each of which may serve only some of the "
     "customers; distances scaled by 1000. The best-known value is the one listed with the instance.",
     "10.1080/03155986.2001.11732443", 1655420),
    ("M-n101-k10-C34-V4", "{inst}/GVRP/M-n101-k10-C34-V4.vrp", "round", "GVRP",
     "M-n101-k10-C34-V4 (100 customers in 34 clusters: 30 groups and 4 single customers, one visit per cluster)",
     "Bektas, T., Erdogan, G. and Roepke, S. (2011). Formulations and branch-and-cut algorithms for the generalized "
     "vehicle routing problem. Transportation Science 45(3), 299-316. Instance as distributed with the PyVRP "
     "benchmark instances (coordinates rounded to integers; groups with a single customer are left out as in "
     "PyVRP's reader); its value is marked optimal there, citing Freitas, M., Silva, J. M. P. and Uchoa, E. (2023), "
     "Computers & Operations Research 149, 106040.",
     "10.1287/trsc.1100.0352", 458),
]

MAX_VALUE = 1 << 44  # pyvrp.constants.MAX_VALUE, the distance PyVRP puts on the edges that break the VRPB order


# Latency problem (sum of arrival times at the customers; CCVRP): the CMT instances of the CCVRP repository
# (https://github.com/MicheleCedolin/CCVRP, data/ccvrp/CMT; the files are those of HGS-CVRP, MIT licence). The fleet size K
# and the best-known values are those of data/instances.csv (Zou, Hao and Wu 2024, Table A.I; all proved optimal by Damiao,
# Silva and Uchoa 2023). Real, unrounded Euclidean distances, stored in thousandths ("exact"). id, file, K, display name, BKS.
LATENCY_EXAMPLES = [
    ("CMT1-latency", "CMT1.vrp", 5, "CMT1 latency (50 customers, 5 vehicles)", 2230.35),
    ("CMT3-latency", "CMT3.vrp", 8, "CMT3 latency (100 customers, 8 vehicles)", 4045.42),
    ("CMT4-latency", "CMT4.vrp", 12, "CMT4 latency (150 customers, 12 vehicles)", 4987.52),
]
LATENCY_REFERENCE = (
    "Christofides, N., Mingozzi, A. and Toth, P. (1979). The vehicle routing problem. In Combinatorial Optimization, "
    "Wiley, 315-338, as distributed with HGS-CVRP. Problem and best-known value: Ngueveu, S. U., Prins, C. and Wolfler Calvo, R. "
    "(2010), Computers & Operations Research 37(11), 1877-1885; value of Zou, Y., Hao, J.-K. and Wu, Q. (2024), "
    "proved optimal by Damiao, C. M., Silva, J. M. P. and Uchoa, E. (2023), 4OR 21(1), 47-71.")


def convert_latency(spec, ccvrp):
    ex_id, fname, k, name, bks = spec
    inst = read_ccvrp(os.path.join(ccvrp, "data", "ccvrp", "CMT", fname))
    return doc_from_ccvrp(inst, k, ex_id, name, LATENCY_REFERENCE, "10.1016/j.cor.2009.06.014", bks)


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
    if rounding == "exact":
        return np.round(1000 * d)
    raise ValueError(rounding)


def truncate(doc, first):
    """Keep the first `first` customers (or requests) of a document that stores its distances as a formula."""
    assert "formula" in doc["matrices"], "explicit matrices cannot be cut here"
    if doc.get("ns"):
        assert first <= doc["ns"]
        doc["ns"] = first
        doc["shipments"] = doc["shipments"][:first]
        nl = doc["nd"] + 2 * first
    else:
        assert first <= doc["nc"]
        doc["nc"] = first
        for key in ("client", "delivery", "pickup", "prize", "release"):
            if key in doc:
                doc[key] = doc[key][:first]
        nl = doc["nd"] + first
    doc["x"], doc["y"] = doc["x"][:nl], doc["y"][:nl]
    doc["truncated"] = first   # a sub-instance made of the first customers (requests); see EXAMPLES
    return doc


def convert(spec, roots):
    ex_id, path, rounding, variant, name, ref, doi, bks, *rest = spec
    data = pyvrp.read(path.format(**roots), round_func=rounding)
    if len(rest) > 1 and rest[1] is not None:
        data = spd_pickups(data, rest[1])
    assert data.num_profiles == 1 or variant == "SDVRPTW"
    assert not data.num_groups or variant == "GVRP"
    assert all(c.required == (c.prize == 0 and c.group is None) for c in data.clients()), \
        "a client is optional exactly when it has a prize or is in a group"
    assert all(g.required and g.mutually_exclusive and not c.prize for g in data.groups() for c in [data.clients()[k] for k in g.clients])
    nd, nc, ns, dims = data.num_depots, data.num_clients, data.num_shipments, data.num_load_dimensions
    nl = nd + nc + 2 * ns

    # Locations in the engine's order: depots, clients, then the pickup and the delivery of each request in turn
    # (a route visit v is at location nd + v; see app/assets/model.js and wasm/src/pyvrp_engine.h).
    ships = data.shipments()
    order = [d.location for d in data.depots()] + [c.location for c in data.clients()]
    for sh in ships:
        order += [sh.pickup.location, sh.delivery.location]
    assert sorted(order) == list(range(nl))

    # PyVRP stores rounded coordinates; the distances were computed from the raw ones.
    raw = np.asarray(vrplib.read_instance(path.format(**roots))["node_coord"], dtype=float)[order]
    x, y = raw[:, 0].copy(), raw[:, 1].copy()
    assert len(x) == nl
    dist = np.asarray(data.distance_matrix(0))[np.ix_(order, order)]
    dur = np.asarray(data.duration_matrix(0))[np.ix_(order, order)]

    f = formula(x, y, rounding)
    allowed = None
    if data.num_profiles > 1:
        # Site-dependent vehicles: PyVRP makes every distance to and from a customer that a profile may not serve
        # MAX_VALUE (diagonal 0). The document stores the allowed customers per profile and the formula matrix once;
        # the profile matrices are rebuilt from them here and must equal PyVRP's (app/assets/model.js blockClients).
        assert nd == 1 and not ns
        allowed = []
        for p in range(data.num_profiles):
            dp = np.asarray(data.distance_matrix(p))[np.ix_(order, order)]
            du = np.asarray(data.duration_matrix(p))[np.ix_(order, order)]
            blocked = [c for c in range(nc) if dp[0, nd + c] >= MAX_VALUE]
            rec = f.copy()
            for c in blocked:
                rec[nd + c, :] = MAX_VALUE
                rec[:, nd + c] = MAX_VALUE
            np.fill_diagonal(rec, 0)
            assert np.array_equal(rec, dp) and np.array_equal(rec, du), f"profile {p} is not the formula with blocked customers"
            allowed.append([c for c in range(nc) if c not in blocked] if blocked else None)
        # the blocked value of the app (PROFILE_BLOCK) must stay far above any route through all customers
        assert PROFILE_BLOCK > 100 * f.max() * (nc + 1)
        dist = dur = f
    backhaul_rule = variant == "VRPB"
    if backhaul_rule:
        # VRPB: linehaul (delivery > 0) before backhaul (pickup > 0), stated in the matrices as PyVRP's reader does
        # and as app/assets/model.js (applyBackhaulRule) does.
        pick = np.array([int(c.pickup[0]) > 0 for c in data.clients()])
        line = np.array([int(c.delivery[0]) > 0 for c in data.clients()])
        f[:nd, nd:][:, pick] = MAX_VALUE
        f[nd:, nd:][np.ix_(pick, line)] = MAX_VALUE
    if np.array_equal(f, dist) and np.array_equal(f, dur):
        matrices = {"formula": "euclid", "round": rounding, **({"backhaul": True} if backhaul_rule else {})}
    else:
        matrices = {"dist": dist.reshape(-1).tolist(), "dur": dur.reshape(-1).tolist()}
        # keep the map faithful: use the coordinates PyVRP stored
        x = np.array([data.locations()[k].x for k in order], dtype=float)
        y = np.array([data.locations()[k].y for k in order], dtype=float)

    doc = {
        "id": ex_id, "name": name, "variant": variant, "reference": ref, "doi": doi,
        "scale": {"dimacs": 10, "exact": 1000}.get(rounding, 1), "rounding": rounding, "bks": bks,
        "nd": nd, "nc": nc, "dims": dims, **({"ns": ns} if ns else {}),
        "x": x.tolist(), "y": y.tolist(),
        "depot": [[num(d.tw_early), num(d.tw_late), num(d.service_duration)] for d in data.depots()],
        "client": [[num(c.service_duration), num(c.tw_early), num(c.tw_late)] for c in data.clients()],
        "delivery": [[int(v) for v in c.delivery] for c in data.clients()],
        "pickup": [[int(v) for v in c.pickup] for c in data.clients()],
        **({"shipments": [[num(sh.pickup.tw_early), num(sh.pickup.tw_late), num(sh.pickup.service_duration),
                           num(sh.delivery.tw_early), num(sh.delivery.tw_late), num(sh.delivery.service_duration),
                           *[int(a) for a in sh.amount]] for sh in ships]} if ns else {}),
        # optional customers with prizes (PCVRPTW): PyVRP's reader makes a client with a prize optional and one without
        # required, which is the convention of the app (app/assets/model.js hasPrizes); the prizes are in distance units
        **({"prize": [int(c.prize) for c in data.clients()]} if any(c.prize for c in data.clients()) else {}),
        # release times: a trip that serves a customer cannot leave the depot before its release time (time units)
        **({"release": [int(c.release_time) for c in data.clients()]} if any(c.release_time for c in data.clients()) else {}),
        # several trips per vehicle: per vehicle type the maximum number of reloads and the depots a vehicle may return
        # to in the middle of a route (app/assets/model.js hasReloads)
        **({"vehicleReload": [[num(v.max_reloads), list(v.reload_depots)] for v in data.vehicle_types()]}
           if any(v.reload_depots for v in data.vehicle_types()) else {}),
        "vehicleTypes": [[num(v.num_available), v.start_depot, v.end_depot, num(v.fixed_cost),
                          num(v.tw_early), num(v.tw_late), num(v.shift_duration), num(v.max_distance),
                          num(v.unit_distance_cost), num(v.unit_duration_cost)]
                         for v in data.vehicle_types()],
        "capacity": [[int(c) for c in v.capacity] for v in data.vehicle_types()],
        # client groups (GVRP): per group its customers (0-based), in PyVRP's order; exactly one is visited. A customer in
        # a group is optional in PyVRP's data (required = False) and has no prize; the app derives that from the groups
        # (app/assets/model.js hasGroups)
        **({"groups": [list(g.clients) for g in data.groups()]} if data.num_groups else {}),
        # site-dependent vehicles: the customers each routing profile may serve (null: all) and the profile of every
        # vehicle type (app/assets/model.js hasProfiles)
        **({"allowed": allowed, "vehicleProfile": [v.profile for v in data.vehicle_types()]} if allowed else {}),
        "matrices": matrices,
    }
    if rest and rest[0] is not None:
        doc = truncate(doc, rest[0])
    return doc


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    ap.add_argument("--instances", default="instances-src", help="checkout of PyVRP/Instances")
    ap.add_argument("--tests", default="pyvrp-src/tests/data", help="tests/data of the pinned PyVRP")
    ap.add_argument("--ccvrp", default="ccvrp-src", help="checkout of MicheleCedolin/CCVRP (the latency examples)")
    args = ap.parse_args()
    roots = {"inst": args.instances, "tests": args.tests}

    os.makedirs(args.out, exist_ok=True)
    index = []
    for spec in EXAMPLES + LATENCY_EXAMPLES:
        doc = convert_latency(spec, args.ccvrp) if spec in LATENCY_EXAMPLES else convert(spec, roots)
        with open(os.path.join(args.out, doc["id"] + ".json"), "w") as fh:
            json.dump(doc, fh, separators=(",", ":"))
        index.append({k: doc[k] for k in ("id", "name", "variant", "reference", "doi", "scale", "bks")}
                     | ({"requests": doc["ns"]} if doc.get("ns") else {})
                     | ({"truncated": doc["truncated"]} if doc.get("truncated") else {}) | {"clients": doc["nc"], "depots": doc["nd"], "vehicleTypes": len(doc["vehicleTypes"]),
                        "file": doc["id"] + ".json", "bytes": os.path.getsize(os.path.join(args.out, doc["id"] + ".json")),
                        "matrices": "formula" if "formula" in doc["matrices"] else "explicit"})
        print(index[-1]["id"], index[-1]["matrices"], index[-1]["bytes"], "bytes")
    with open(os.path.join(args.out, "index.json"), "w") as fh:
        json.dump(index, fh, indent=1)


if __name__ == "__main__":
    main()
