# Native driver: the engine without the browser

`native_solve` is the engine of the page (the C++ port of the PyVRP 0.14.1 iterated local search on the unmodified PyVRP
core) as a command-line program. It is for batch work: benchmark sweeps, many seeds, long runs on a workstation or an
HPC cluster. It reads an instance in the plain-text format of the engine, runs a fixed number of iterations with a given
seed and prints one JSON object. The same seed and iteration count give the same routes as the browser and as Python
PyVRP 0.14.1 (`scripts/parity.py` checks this in CI, also for the released binary).

## Get it

* **Release archive** (static Linux x86-64, no dependencies, baseline instruction set so that it also runs on older
  nodes): `vrp-variants-native-linux-x86_64-<version>.tar.gz` on the GitHub release, with a `.sha256` file. Every build of
  the engine files also leaves the archive as the artifact `native-linux-x86_64` of the `native-binaries` workflow.
* **Build it yourself**: `PYVRP_SRC=/path/to/PyVRP-v0.14.1 wasm/build.sh native build/native` (g++ with C++20, about 25 s
  on two cores) gives `build/native/native_solve`; add `EXTRA_COMPILE="-static"` for a static binary.

## Use it

```
python3 -I scripts/export_instance.py INSTANCE.vrp instance.txt dimacs    # needs: pip install pyvrp==0.14.1 vrplib
native_solve instance.txt SEED ITERATIONS [trace.csv] [checkpoints=N1,N2,...]
```

The third argument of the exporter is the rounding of the distances and must be the one of the benchmark set:
`round` (X sets: CVRP, HFVRP, VRPB, GVRP), `dimacs` (Solomon, Gehring-Homberger, multi-depot, prize-collecting,
multi-trip: distances times 10, truncated), `exact` (Li and Lim, site-dependent: distances times 1000, as in the
PyVRP benchmark files). Further words after it: `open` (open routes), `fleet` (fewer vehicles first), `spd`
(simultaneous pickup and delivery, derived pickups). The output has `cost`, `distance`, `feasible`, `iterations` and the
`routes`; the cost is in the integer units of the instance (divide by 10 or 1000 for the usual units; HFVRP files have
their unit costs multiplied by 100). The optional `trace.csv` holds the penalised cost of every iteration. With `checkpoints=` as the last argument the output also has
`"checkpoints"`: for each listed iteration count (at most ITERATIONS) the best cost so far, whether it is feasible, and the
seconds until then. The search does not depend on the iteration limit, so this cost is the cost of a run with that limit and
the same seed (tested in CI against separate runs); no trace file can be combined with it.

## Benchmark sweeps on a cluster

`scripts/benchmark_sets.py` runs the binary over the sets of the
[PyVRP benchmark instances](https://github.com/PyVRP/Instances) (1,035 instances: CVRP 100, HFVRP 100, VRPB 90, VRPTW
Solomon 56 and Gehring-Homberger 60, MDVRPTW 28, PDPTW Li and Lim 296, PCVRPTW 60, MTVRPTWR 171, SDVRPTW 52, GVRP 22)
and compares with the best-known solutions. The budget is a number of iterations (`--iters-per-customer`, default 50),
not a time, so a result is reproducible on any machine. The best-known cost is the `.sol` file read and evaluated with
PyVRP on the same instance and rounding (the `Cost` line of the file is kept in the column `bks_file`; for some sets it
has another scale, and the MDVRPTW files differ by more than a scale, see `docs/benchmarks.md`).

```
python3 -m venv .venv && .venv/bin/pip install pyvrp==0.14.1 vrplib
git clone --depth 1 https://github.com/PyVRP/Instances.git
# one job of a job array (shard i of N, any scheduler: SLURM_ARRAY_TASK_ID, PBS_ARRAYID, ...)
.venv/bin/python -I scripts/benchmark_sets.py run --instances Instances --native ./native_solve \
    --seeds 1 2 3 4 5 --iters-per-customer 50 --shard $I/$N --out results/shard$I.csv
# afterwards, on any machine
.venv/bin/python -I scripts/benchmark_sets.py summary 'results/*.csv'
```

A shard takes every N-th instance after sorting by size, so the shards take about the same time. A run that is stopped
can be started again with the same command: the rows already in the CSV are skipped. `--sets` and `--limit` select sets
or a few evenly spread instances for a quick look.
