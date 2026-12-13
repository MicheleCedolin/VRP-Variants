"""Export a PyVRP ProblemData (single profile) to the plain-text format read by
wasm/test/native_solve.cpp and by the parity tests.

Only features supported by the engine at this milestone are exported; anything
else raises, so a parity check can never silently compare different problems.
"""
from __future__ import annotations

import sys

import pyvrp
import vrplib  # noqa: F401  (only used through pyvrp.read)


def open_routes(data: pyvrp.ProblemData) -> pyvrp.ProblemData:
    """Open routes (OVRP convention of the literature): the vehicle ends at its last customer, so every
    client -> depot distance and duration is 0. The browser app does the same in app/assets/model.js."""
    import numpy as np

    nd = data.num_depots
    dists, durs = [], []
    for p in range(data.num_profiles):  # every routing profile: the return to the depot is free on all of them
        for mat, out in ((data.distance_matrix(p), dists), (data.duration_matrix(p), durs)):
            m = np.array(mat).copy()
            m[nd:, :nd] = 0
            out.append(m)
    return data.replace(distance_matrices=dists, duration_matrices=durs)


# Site-dependent vehicles (several routing profiles): pyvrp.read makes the distance and the duration to and from every
# client that a vehicle type may not serve 2^44 (pyvrp.constants.MAX_VALUE). Together with the penalties of the search
# (up to 100,000 per unit) the sums reach the limit of a 64-bit integer, so the cost overflows (signed overflow, found
# with -fsanitize=signed-integer-overflow on PR02) and the first local search needs minutes instead of seconds. The app
# and these tests use 2^33 instead, still hundreds of times the cost of any solution of the bundled instances. The
# Python runs of the parity tests get the same matrices (shrink_blocked), so they remain comparable.
PROFILE_BLOCK = 1 << 33


def shrink_blocked(data: pyvrp.ProblemData) -> pyvrp.ProblemData:
    """Replace the 2^44 of pyvrp.read in the matrices of every routing profile by PROFILE_BLOCK (see above). Does
    nothing for a single routing profile (the backhaul rule of VRPB uses 2^44 too, and is left as PyVRP reads it)."""
    import numpy as np

    if data.num_profiles == 1:
        return data
    max_value = 1 << 44
    dists = [np.where(np.array(data.distance_matrix(p)) >= max_value, PROFILE_BLOCK, np.array(data.distance_matrix(p)))
             for p in range(data.num_profiles)]
    durs = [np.where(np.array(data.duration_matrix(p)) >= max_value, PROFILE_BLOCK, np.array(data.duration_matrix(p)))
            for p in range(data.num_profiles)]
    return data.replace(distance_matrices=dists, duration_matrices=durs)


def spd_pickups(data: pyvrp.ProblemData, seed: int = 1) -> pyvrp.ProblemData:
    """Simultaneous pickup and delivery (VRPSPD) derived from a delivery-only instance: every customer also has a
    pickup of round((0.5 + r) * delivery), r uniform in [0, 1) from numpy's default_rng(seed). The rule is the one of
    the random instances of Dethloff (2001), P = (0.5 + r) D with r uniform on [0, 1]; the customers, deliveries and
    capacity are those of the delivery-only instance, so the resulting instances are NOT instances of the literature.
    scripts/export_examples.py and the browser tests use it."""
    import numpy as np

    if data.num_load_dimensions != 1 or data.num_shipments:
        raise ValueError("derived pickups: one load dimension and no shipments only")
    rng = np.random.default_rng(seed)
    clients = []
    for c, r in zip(data.clients(), rng.random(data.num_clients)):
        clients.append(pyvrp.Client(location=c.location, delivery=c.delivery,
                                    pickup=[int(round((0.5 + r) * int(c.delivery[0])))],
                                    service_duration=c.service_duration, tw_early=c.tw_early, tw_late=c.tw_late,
                                    release_time=c.release_time, prize=c.prize, required=c.required, group=c.group,
                                    name=c.name))
    return data.replace(clients=clients)


def fleet_first(data: pyvrp.ProblemData, m_scale: float = 1.0) -> pyvrp.ProblemData:
    """Fewer vehicles first (hierarchical objective: fleet size, then distance). Every vehicle used costs an extra
    fixed amount M, larger than the cost of the solution that serves each customer on its own route; the browser
    app does the same in app/assets/model.js (fleetFirstCost). Call it on the closed problem, before open_routes().
    Only for fleets without fixed vehicle costs."""
    import numpy as np

    if data.num_profiles != 1:
        raise ValueError("only a single routing profile is supported")
    vts = data.vehicle_types()
    if any(v.fixed_cost for v in vts):
        raise ValueError("fleet_first is only defined for fleets without fixed vehicle costs")
    nd = data.num_depots
    dist = np.array(data.distance_matrix(0))
    dur = np.array(data.duration_matrix(0))
    out_d, back_d = dist[:nd, nd:].max(axis=0), dist[nd:, :nd].max(axis=1)
    out_t, back_t = dur[:nd, nd:].max(axis=0), dur[nd:, :nd].max(axis=1)
    per_client = np.max(
        [v.unit_distance_cost * (out_d + back_d) + v.unit_duration_cost * (out_t + back_t) for v in vts], axis=0
    )
    total = int(per_client.sum())
    m = (total if m_scale == 1.0 else int(total * m_scale)) + 1  # m_scale != 1 only in experiments; the app and the parity tests use 1
    return data.replace(vehicle_types=[v.replace(fixed_cost=m) for v in vts])


def export(data: pyvrp.ProblemData, path: str) -> None:
    if data.num_profiles > 1 and data.num_shipments:
        raise ValueError("routing profiles are only supported without pickup and delivery shipments")
    for g in data.groups():
        # PyVRP's reader makes every group required and mutually exclusive; the engine builds the groups the same way
        # (clients of a group in the order of PyVRP's group, which the search can depend on)
        if not g.required or not g.mutually_exclusive:
            raise ValueError("only required mutually exclusive client groups are supported")
    if sorted({c.group for c in data.clients() if c.group is not None}) != list(range(data.num_groups)):
        raise ValueError("client groups must be numbered 0 .. n-1 and every one needs a client")

    dims = data.num_load_dimensions
    nd, nc, ns = data.num_depots, data.num_clients, data.num_shipments
    nl = nd + nc + 2 * ns
    assert data.num_locations == nl, "every location must belong to a depot, a client or a shipment"

    # The engine numbers locations: depots, clients, then the pickup and the delivery of each shipment in turn
    # (so that a route visit v is at location nd + v). Re-order the locations of the file accordingly.
    ships = data.shipments()
    order = [d.location for d in data.depots()] + [c.location for c in data.clients()]
    for sh in ships:
        order += [sh.pickup.location, sh.delivery.location]
    assert sorted(order) == list(range(data.num_locations)), "locations are not a permutation"
    locs = data.locations()

    # Optional clients with prizes, release times and client groups: every client row ends with prize, required,
    # release time, group (-1: none) and position in the group (header field 6 = 5). Reloading at depots and routing profiles (site-dependent vehicles): every vehicle type row
    # ends with the maximum number of reloads, a bit mask of the reload depots and the routing profile (header field
    # 7 = 3); the file then holds one distance and one duration matrix per profile. See PV_CL_EXTRA and PV_VTX_FIELDS
    # in pyvrp_engine.h.
    int64_max = 2**63 - 1
    if nd > 63:
        raise ValueError("reload depots are a bit mask: at most 63 depots")
    position = {c: k for g in data.groups() for k, c in enumerate(g.clients)}
    extra = any(c.prize or not c.required or c.release_time or c.group is not None for c in data.clients())
    reloads = any(v.reload_depots for v in data.vehicle_types())
    profiles = data.num_profiles > 1
    head = f"{nd} {nc} {dims} {data.num_vehicle_types} {ns}"
    if extra or reloads or profiles:
        head += " 5" if extra else " 0"
    if reloads or profiles:
        head += " 3"
    lines = [head]
    for k in order:
        lines.append(f"{round(locs[k].x)} {round(locs[k].y)}")
    for depot in data.depots():
        lines.append(f"{depot.tw_early} {depot.tw_late} {depot.service_duration}")

    for idx, c in enumerate(data.clients()):
        row = [c.service_duration, c.tw_early, c.tw_late, *c.delivery, *c.pickup]
        if extra:
            row += [c.prize, int(c.required), c.release_time, -1 if c.group is None else c.group, position.get(idx, 0)]
        lines.append(" ".join(map(str, row)))

    for v in data.vehicle_types():
        if (
            v.max_overtime
            or v.unit_overtime_cost
            or v.start_late != v.tw_late
        ):
            raise ValueError("unsupported vehicle type features")
        row = [
            v.num_available,
            v.start_depot,
            v.end_depot,
            v.fixed_cost,
            v.tw_early,
            v.tw_late,
            v.shift_duration,
            v.max_distance,
            v.unit_distance_cost,
            v.unit_duration_cost,
            *v.capacity,
        ]
        if reloads or profiles:
            row += [min(v.max_reloads, int64_max), sum(1 << d for d in v.reload_depots), v.profile]
        lines.append(" ".join(map(str, row)))

    for k, sh in enumerate(ships):
        if sh.prize or not sh.required:
            raise ValueError("optional shipments are not supported")
        p, d = sh.pickup, sh.delivery
        lines.append(" ".join(map(str, [nd + nc + 2 * k, nd + nc + 2 * k + 1,
                                        p.tw_early, p.tw_late, p.service_duration,
                                        d.tw_early, d.tw_late, d.service_duration, *sh.amount])))

    import numpy as np

    # all distance matrices (one per routing profile), then all duration matrices
    for getter in (data.distance_matrix, data.duration_matrix):
        for p in range(data.num_profiles):
            mat = getter(p)
            assert mat.shape == (nl, nl)
            mat = np.asarray(mat)[np.ix_(order, order)]
            lines.append(" ".join(map(str, mat.reshape(-1).tolist())))

    with open(path, "w") as fh:
        fh.write("\n".join(lines) + "\n")


if __name__ == "__main__":
    src, dst = sys.argv[1], sys.argv[2]
    rounding = sys.argv[3] if len(sys.argv) > 3 else "dimacs"
    flags = set(sys.argv[4:])  # "open", "fleet" and/or "spd" (derived pickups, see spd_pickups)
    data = shrink_blocked(pyvrp.read(src, round_func=rounding))
    if "spd" in flags:
        data = spd_pickups(data, 1)
    if "fleet" in flags:
        data = fleet_first(data)  # on the closed problem
    if "open" in flags:
        data = open_routes(data)
    export(data, dst)
