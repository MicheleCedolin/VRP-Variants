# Benchmark sweep on a Grid Engine cluster

Runs the native C++ driver of VRP-Variants (PyVRP 0.14.1 ILS, see `docs/native-driver.md`) over all instances of
[PyVRP/Instances](https://github.com/PyVRP/Instances) (1,035 instances in 15 sets) and compares with the best known
solutions (`docs/benchmarks.md`). Written for a cluster with an old system (checked case: CentOS 7, glibc 2.17, Python 2.7,
Grid Engine) where the PyVRP wheels cannot be installed.

```
git clone https://github.com/MicheleCedolin/VRP-Variants && cd VRP-Variants
bash scripts/cluster/setup.sh                    # once, on the login node: 15 to 30 minutes
bash scripts/cluster/submit.sh smoke             # 2 tasks through the queue, a few minutes
bash scripts/cluster/submit.sh full 32 32        # the sweep: 32 shards, 32 tasks at once
bash scripts/cluster/submit.sh status            # runs finished per shard
bash scripts/cluster/submit.sh collect           # one CSV and the summary table
```

| File | What it does |
| --- | --- |
| `setup.sh` | conda environment (Python 3.12, `gxx_linux-64` 13), PyVRP 0.14.1 built from source without LTO (conda's `ar` cannot handle LTO objects: the extension would lack spdlog), the native driver built with the same compiler, then the checks of CI: identical traces, costs, distances and routes against Python PyVRP (`scripts/parity.py`) and a two-instance benchmark run |
| `prefetch_subprojects.py` | used by `setup.sh` when Meson cannot download spdlog and pybind11: fetches them from github.com and checks the hashes of the wrap files |
| `submit.sh` | `smoke`, `full`, `status`, `collect` (above); writes the settings of a run to `work/runs/<tag>/config.sh` |
| `sweep.sh` | one task of the array job: shard `SGE_TASK_ID-1` of `SGE_TASK_LAST`; a task that is started again continues where it stopped |

Settings (variables): `SEEDS` (default `1 2 3 4 5`), `IPC` (iterations per customer, default 50; the budget of a run is
`max(1000, IPC × n)`), `SETS` (default all 15), `TAG` (name of the run), `CONDA_ENV` (conda environment, `vrpx`), `CONDA_BASE`
(`~/miniforge3`), `WORK` (`<repository>/work`), `JOBS` (compile jobs of the native driver in `setup.sh`, 6).
`TIMEOUT` (seconds one run may take, default 7200; at 500 iterations per customer a run on the large pickup-and-delivery sets can take about an hour and a half or longer on a loaded node, so set a larger value, e.g. `TIMEOUT=43200`; a run that is stopped by it is recorded as an error and skipped when the run is continued), `CHECKPOINTS` (for example `"50 100 200 500"`, each at most `IPC`): one run also records the best cost and the engine seconds at
these budgets (the column `checkpoints` of the CSV); the search does not depend on the iteration limit, so the cost at a
checkpoint is the cost of a separate run with that budget. This needs the native driver that has checkpoints (the commit that introduced `CHECKPOINTS`)
(`git pull`, then `bash scripts/cluster/setup.sh` again; `submit.sh` refuses an older binary). `collect` prints the table
"Budget" and, with `REF=<results CSV of an earlier sweep>` (and `REF_AT=<its budget in iterations per customer>`, default 50),
checks that the costs of that checkpoint are identical to the earlier ones.

Notes

* `submit.sh` queues the array job as rerunnable (`qsub -r y`, when this qsub knows the option): a task on a node that fails
  or is restarted is started again by the scheduler and continues where it stopped. A task that was killed for another reason
  (a time limit of the queue, `qdel`) is not started again: run the same `submit.sh full ...` command again (same tag and
  number of shards); the finished runs are skipped. `status` shows the runs finished and the runs expected.
* One run is single-threaded; a task runs its instances one after the other. The number of tasks at once (`-tc`) is what
  keeps the sweep to a part of a shared queue.
* The shards are balanced: the instances are sorted by size, largest first, and shard `i` takes every N-th. Do not change
  the number of shards of a run that is continued.
* Results are in `work/runs/<tag>/results/shard*.csv`, logs in `work/runs/<tag>/logs/`. `work/` is not part of the
  repository (it is in `.gitignore`).
* Everything is built at the pinned commits (`PYVRP_PIN` for PyVRP; the commit of the instances is written in
  `setup.sh` and in `work/setup-report.txt`), so another machine gets the same numbers for the same seeds.

## Statistics over the seeds

After `collect` has been run for every TAG, `python3 scripts/seed_stats.py 'work/runs/hard-500-*/results-*.csv' 'work/runs/rest-500-*/results-*.csv' --seeds 1-10`
prints, for every set and checkpoint, the mean gap of a single run with its standard deviation between seeds, the standard deviation within an
instance, and the best of the first 5 and of all 10 seeds. It only reads the result files; it can be run while jobs are still running (instances
with missing seeds are then reported as incomplete).
