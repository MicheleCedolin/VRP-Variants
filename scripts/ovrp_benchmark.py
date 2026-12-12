"""OVRP literature check: open routes with the hierarchical objective (fleet size first, then distance) on the
benchmark sets used for the open VRP, solved by the native build of the engine (the same C++ code as the
WebAssembly build), compared with the best known solutions of the literature.

Instance sets (not redistributed here; download them yourself):
  * Christofides, Mingozzi, Toth (1979), 14 problems p01-p14 (files vrpnc1.txt ... vrpnc14.txt)
  * Fisher (1994), problems f11 and f12 (F-n72-k4.vrp, F-n135-k7.vrp)
  * Golden, Wasil, Kelly, Chao (1998), the first 8 problems pr01-pr08 (kelly01.txt ... kelly08.txt)
Conventions of the OVRP literature (Repoussis et al. 2010; Vidal et al. 2014, electronic companion, tables 17-18):
the objective is the fleet size first and the (real-valued) distance second; vehicles do not return to the
depot; the route duration limit of the Christofides problems (travel + service times) is multiplied by 0.9;
the Golden et al. problems have no duration limit. The best known values below are copied from that table.

    python3 -I scripts/ovrp_benchmark.py --native <native_solve> --cmt <dir with vrpnc*.txt> \
        --fisher <dir with F-n*.vrp> --kelly <dir with kelly*.txt> --seconds 20 --seed 1 --jobs 2 --out out.json

Distances are scaled by 100 and rounded for the search (like the DIMACS convention uses 10); the reported
distance is recomputed from the routes with the exact Euclidean distances.
"""
from __future__ import annotations

import argparse
import json
import math
import os
import subprocess
import sys
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import pyvrp

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from export_instance import export, fleet_first, open_routes  # noqa: E402

SCALE = 100

# (instance, customers, best known fleet size, best known distance): Vidal et al. (2014), EC tables 17 and 18.
BKS = {
    "p01": (5, 416.06), "p02": (10, 567.14), "p03": (8, 639.74), "p04": (12, 733.13), "p05": (16, 883.50),
    "p06": (6, 412.96), "p07": (10, 583.19), "p08": (9, 644.63), "p09": (13, 757.84), "p10": (17, 874.71),
    "p11": (7, 682.12), "p12": (10, 534.24), "p13": (11, 899.16), "p14": (11, 591.87),
    "f11": (4, 177.00), "f12": (7, 769.55),
    "pr01": (9, 4544.46), "pr02": (10, 7215.48), "pr03": (9, 9773.83), "pr04": (10, 12389.43),
    "pr05": (5, 6018.52), "pr06": (7, 7721.16), "pr07": (8, 9180.93), "pr08": (10, 10326.57),
}


class Inst:
    def __init__(self, name, depot, pts, demand, cap, limit, service):
        self.name, self.depot, self.pts, self.demand = name, depot, pts, demand
        self.cap, self.limit, self.service = cap, limit, service  # limit/service in distance units, or None

    def d(self, a, b):
        return math.hypot(a[0] - b[0], a[1] - b[1])


def read_cmt(path, name, duration_factor=0.9):
    """Christofides-Mingozzi-Toth file: n Q D s / depot x y / n lines x y q. D = 0 or very large: no limit."""
    rows = [list(map(float, ln.split())) for ln in open(path) if ln.strip()]
    n, q, dmax, s = int(rows[0][0]), rows[0][1], rows[0][2], rows[0][3]
    depot = tuple(rows[1][:2])
    pts = [tuple(r[:2]) for r in rows[2:2 + n]]
    dem = [r[2] for r in rows[2:2 + n]]
    limit = dmax * duration_factor if 0 < dmax < 1e6 else None
    return Inst(name, depot, pts, dem, q, limit, s)


def read_kelly(path, name):
    """Golden et al. file: n Q D s BKS / depot x y / n lines x y q. The duration limit is not used (OVRP)."""
    rows = [list(map(float, ln.split())) for ln in open(path) if ln.strip()]
    n, q = int(rows[0][0]), rows[0][1]
    depot = tuple(rows[1][:2])
    pts = [tuple(r[:2]) for r in rows[2:2 + n]]
    dem = [r[2] for r in rows[2:2 + n]]
    return Inst(name, depot, pts, dem, q, None, 0.0)


def read_tsplib(path, name):
    cap, coords, dem, sect = None, {}, {}, None
    for ln in open(path):
        ln = ln.strip()
        if not ln or ln == "EOF":
            continue
        if ln.startswith("CAPACITY"):
            cap = float(ln.split(":")[1])
        elif ln.endswith("_SECTION"):
            sect = ln
        elif sect == "NODE_COORD_SECTION":
            i, x, y = ln.split()[:3]
            coords[int(i)] = (float(x), float(y))
        elif sect == "DEMAND_SECTION":
            i, q = ln.split()[:2]
            dem[int(i)] = float(q)
    ids = sorted(coords)
    depot = coords[ids[0]]
    return Inst(name, depot, [coords[i] for i in ids[1:]], [dem[i] for i in ids[1:]], cap, None, 0.0)


def load(args):
    out = []
    for i in range(1, 15):
        out.append(read_cmt(os.path.join(args.cmt, f"vrpnc{i}.txt"), f"p{i:02d}"))
    for name, fn in (("f11", "F-n72-k4.vrp"), ("f12", "F-n135-k7.vrp")):
        out.append(read_tsplib(os.path.join(args.fisher, fn), name))
    for i in range(1, 9):
        out.append(read_kelly(os.path.join(args.kelly, f"kelly{i:02d}.txt"), f"pr{i:02d}"))
    return out


def problem_data(inst: Inst) -> pyvrp.ProblemData:
    nodes = [inst.depot] + inst.pts
    xy = np.array(nodes)
    dx = xy[:, None, 0] - xy[None, :, 0]
    dy = xy[:, None, 1] - xy[None, :, 1]
    mat = np.round(SCALE * np.hypot(dx, dy)).astype(np.int64)
    locations = [pyvrp.Location(x=int(round(x)), y=int(round(y))) for x, y in nodes]  # index 0: the depot
    clients = [
        pyvrp.Client(location=i + 1, delivery=[int(round(q))], service_duration=int(round(SCALE * inst.service)))
        for i, q in enumerate(inst.demand)
    ]
    kw = {}
    if inst.limit is not None:
        kw["shift_duration"] = int(round(SCALE * inst.limit))
    vt = pyvrp.VehicleType(num_available=len(clients), capacity=[int(round(inst.cap))], **kw)
    return pyvrp.ProblemData(locations=locations, clients=clients, depots=[pyvrp.Depot(location=0)],
                             vehicle_types=[vt], distance_matrices=[mat], duration_matrices=[mat])


def evaluate(inst: Inst, routes):
    """Exact open-route distance, fleet size and the largest route duration (travel + service) of a solution."""
    total, worst = 0.0, 0.0
    for r in routes:
        prev, dist = inst.depot, 0.0
        for c in r:
            dist += inst.d(prev, inst.pts[c])
            prev = inst.pts[c]
        total += dist
        worst = max(worst, dist + inst.service * len(r))
    served = sorted(c for r in routes for c in r)
    ok = served == list(range(len(inst.pts)))
    loads_ok = all(sum(inst.demand[c] for c in r) <= inst.cap + 1e-9 for r in routes)
    return total, len(routes), worst, ok and loads_ok


def native(binary, path, seed, iters):
    t = time.perf_counter()
    with tempfile.NamedTemporaryFile("w+", suffix=".csv") as tf:
        out = subprocess.run([binary, path, str(seed), str(iters), tf.name], check=True, capture_output=True, text=True).stdout
    return json.loads(out), time.perf_counter() - t


def solve_timed(args, data, name, tmp, seconds):
    """Export `data`, calibrate the iteration count for about `seconds` and solve with the native engine."""
    path = os.path.join(tmp, name + ".txt")
    export(data, path)
    # two short runs give the per-iteration time and the start-up time (the initial exhaustive search grows with
    # the instance size)
    _, t1 = native(args.native, path, args.seed, 100)
    _, t2 = native(args.native, path, args.seed, 400)
    per_iter = max((t2 - t1) / 300, 1e-5)
    startup = max(t1 - 100 * per_iter, 0.0)
    iters = max(400, int((seconds - startup) / per_iter))
    return native(args.native, path, args.seed, iters)


def capped(data, k):
    """Same problem with at most k vehicles and without the extra cost per vehicle."""
    return data.replace(vehicle_types=[v.replace(num_available=k, fixed_cost=0) for v in data.vehicle_types()])


def run_one(args, inst: Inst, tmp):
    closed = problem_data(inst)
    m_bks, d_bks = BKS[inst.name]
    total = 0.0
    if args.mode == "cap":  # upper bound of a two-stage method: the fleet size of the literature as a hard limit
        res, secs = solve_timed(args, capped(open_routes(closed), m_bks), inst.name, tmp, args.seconds)
        total += secs
    else:
        full = open_routes(fleet_first(closed, args.m_scale))  # fleet_first on the closed problem, then open routes
        if args.mode == "two-stage":  # stage 1: fewer vehicles first for 30 % of the time, stage 2: that fleet as limit
            res1, secs1 = solve_timed(args, full, inst.name + "-s1", tmp, 0.3 * args.seconds)
            total += secs1
            res = res1
            if res1["feasible"]:
                k = len(res1["routes"])
                res2, secs2 = solve_timed(args, capped(open_routes(closed), k), inst.name + "-s2", tmp, 0.7 * args.seconds)
                total += secs2
                if res2["feasible"]:
                    d1 = evaluate(inst, res1["routes"])[0]
                    d2 = evaluate(inst, res2["routes"])[0]
                    res = res2 if len(res2["routes"]) <= k and d2 <= d1 else res1
        else:
            res, secs = solve_timed(args, full, inst.name, tmp, args.seconds)
            total += secs
    secs = total
    if not res["feasible"]:
        return {"instance": inst.name, "n": len(inst.pts), "feasible": False, "iterations": res["iterations"], "seconds": secs}
    dist, m, worst, valid = evaluate(inst, res["routes"])
    return {
        "instance": inst.name, "n": len(inst.pts), "feasible": True, "valid": valid,
        "fleet": m, "fleet_bks": m_bks, "distance": round(dist, 2), "distance_bks": d_bks,
        "gap_pct": round(100 * (dist - d_bks) / d_bks, 2),
        "worst_duration": round(worst, 2), "limit": inst.limit,
        "iterations": res["iterations"], "seconds": round(secs, 1), "seed": args.seed,
        "mode": args.mode, "m_scale": args.m_scale,
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--native", required=True)
    ap.add_argument("--cmt", required=True)
    ap.add_argument("--fisher", required=True)
    ap.add_argument("--kelly", required=True)
    ap.add_argument("--seconds", type=float, default=20)
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--jobs", type=int, default=2)
    ap.add_argument("--only", nargs="*", help="instance names, e.g. p01 pr05")
    ap.add_argument("--m-scale", type=float, default=1.0, dest="m_scale",
                    help="experiment: multiply the extra cost per vehicle by this factor (the app uses 1)")
    ap.add_argument("--mode", choices=["fleet-first", "cap", "two-stage"], default="fleet-first",
                    help="experiments: cap = fleet size of the literature as a hard limit, two-stage = fewer vehicles "
                         "first for 30 %% of the time, then that fleet as a limit (the app uses fleet-first)")
    ap.add_argument("--out")
    args = ap.parse_args()

    insts = [i for i in load(args) if not args.only or i.name in args.only]
    with tempfile.TemporaryDirectory() as tmp, ThreadPoolExecutor(args.jobs) as pool:
        rows = list(pool.map(lambda i: run_one(args, i, tmp), insts))

    print(f"{'inst':5} {'n':>4} {'m':>3} {'m*':>3} {'distance':>10} {'BKS':>10} {'gap %':>7} {'iters':>8} {'s':>5}  checks")
    for r in rows:
        if not r["feasible"]:
            print(f"{r['instance']:5} {r['n']:>4}  no feasible solution after {r['iterations']} iterations")
            continue
        notes = []
        if not r["valid"]:
            notes.append("INVALID")
        if r["limit"] and r["worst_duration"] > r["limit"] + 0.05:
            notes.append(f"duration {r['worst_duration']} > {r['limit']}")
        flag = "=" if r["fleet"] == r["fleet_bks"] else ("<" if r["fleet"] < r["fleet_bks"] else ">")
        print(f"{r['instance']:5} {r['n']:>4} {r['fleet']:>3} {r['fleet_bks']:>3} {r['distance']:>10.2f} {r['distance_bks']:>10.2f} "
              f"{r['gap_pct']:>+7.2f} {r['iterations']:>8} {r['seconds']:>5.1f}  fleet {flag} " + " ".join(notes))
    if args.out:
        json.dump(rows, open(args.out, "w"), indent=1)


if __name__ == "__main__":
    main()
