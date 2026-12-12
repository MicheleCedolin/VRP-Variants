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

    if data.num_profiles != 1:
        raise ValueError("only a single routing profile is supported")
    nd = data.num_depots
    mats = []
    for mat in (data.distance_matrix(0), data.duration_matrix(0)):
        m = np.array(mat).copy()
        m[nd:, :nd] = 0
        mats.append(m)
    return data.replace(distance_matrices=[mats[0]], duration_matrices=[mats[1]])


def export(data: pyvrp.ProblemData, path: str) -> None:
    if data.num_profiles != 1:
        raise ValueError("only a single routing profile is supported")
    if data.num_groups or data.num_shipments:
        raise ValueError("groups/shipments are not supported yet")

    dims = data.num_load_dimensions
    nd, nc = data.num_depots, data.num_clients
    nl = nd + nc

    lines = [f"{nd} {nc} {dims} {data.num_vehicle_types}"]
    for loc in data.locations():
        lines.append(f"{round(loc.x)} {round(loc.y)}")
    for depot in data.depots():
        lines.append(f"{depot.tw_early} {depot.tw_late} {depot.service_duration}")

    for c in data.clients():
        if c.release_time or c.prize or not c.required or c.group is not None:
            raise ValueError("optional clients/release times are not supported")
        row = [c.service_duration, c.tw_early, c.tw_late, *c.delivery, *c.pickup]
        lines.append(" ".join(map(str, row)))

    for v in data.vehicle_types():
        if (
            v.reload_depots
            or v.max_overtime
            or v.unit_overtime_cost
            or v.profile != 0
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
        lines.append(" ".join(map(str, row)))

    for mat in (data.distance_matrix(0), data.duration_matrix(0)):
        assert mat.shape == (nl, nl)
        lines.append(" ".join(map(str, mat.reshape(-1).tolist())))

    with open(path, "w") as fh:
        fh.write("\n".join(lines) + "\n")


if __name__ == "__main__":
    src, dst = sys.argv[1], sys.argv[2]
    rounding = sys.argv[3] if len(sys.argv) > 3 else "dimacs"
    data = pyvrp.read(src, round_func=rounding)
    if len(sys.argv) > 4 and sys.argv[4] == "open":
        data = open_routes(data)
    export(data, dst)
