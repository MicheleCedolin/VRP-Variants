# Benchmarks: best-known solutions and parallel runs

What has been run, what it shows, and what has not been run yet. Everything here can be reproduced with the scripts named
in each section; the numbers of the tables are in `docs/data/`.

## In short

* The engine was compared with the best-known solutions (BKS) of the **PyVRP benchmark instances**. They cover all problem
  types of the app except the simultaneous pickup and delivery (no benchmark: the example is derived), the open-route
  problem (its own comparison with 24 instances, see the README) and the latency problem (CCVRP instances, own comparison,
  see the README). That is **1,035 instances**; `scripts/benchmark_sets.py` runs them.
* **The full sweep has been run** (15 December 2026, a university cluster): all 1,035 instances, 5 seeds, 50 iterations per
  customer (at least 1,000), 5,175 runs, 150.5 CPU hours, 5 h 52 min on 32 tasks. Every run was feasible and none ended below
  the BKS. The best of the five seeds is on average **+1.16 %** above the BKS over all instances (the mean of the single seeds:
  +1.48 %); it equals the BKS on 235 instances (22.7 %) and is within 1 % on 543 (52.5 %). The results by set are in the
  section "Full sweep" below.
* At this budget the pickup-and-delivery sets of 100 and 200 requests and the Solomon set are at or very near the BKS; the
  sets with the largest remaining gap are MDVRPTW (+2.52 %), MTVRPTWR (+2.42 %), SDVRPTW (+2.29 %), VRPTW-GH1000 (+1.68 %)
  and HFVRP (+1.53 %). The cause was not investigated.
* The quick look of 53 instances (below) suggested that the gap grows with the size. The full sweep does not show that across
  the sets (mean gap 1.15 % up to 300 customers, 1.11 % for 301 to 600, 1.21 % above 600), but that comparison is confounded
  by the composition of the sets. Within the pickup-and-delivery family the gap does grow with the size (0.00, 0.04, 0.34,
  0.46, 0.68 % for 100 to 800 requests). The earlier sentence came from a selection of instances and is withdrawn.
* Do not read a gap of 1 to 5 % on a 1,000-customer instance as a limit of the method: the BKS of these sets come from long
  runs of strong solvers, and the budget here is a fixed number of iterations, not a time.

## The benchmark sets

All instance files and the best-known solutions are those of the
[PyVRP benchmark instances](https://github.com/PyVRP/Instances) repository (the license of each set is the one given
there; the instances are not copied into this repository). Rounding is the one the bundled examples use.

| Set (`--sets`) | Problem | Instances | Customers | Rounding | Source of the instances (as given with the files) |
|---|---|---|---|---|---|
| CVRP | capacitated | 100 | 100-1000 | round | Uchoa et al. (2017), X set |
| HFVRP | heterogeneous fleet, fixed and variable costs | 100 | 100-1000 | round | Pessoa et al. (2018), built on the X set |
| VRPB | backhauls | 90 | 523-1000 | round | Queiroga et al. (2020), the 90 largest |
| VRPTW-Solomon | time windows | 56 | 100 | dimacs | Solomon (1987) |
| VRPTW-GH1000 | time windows | 60 | 1000 | dimacs | Gehring and Homberger |
| MDVRPTW | several depots, time windows | 28 | 363-971 | dimacs | after Vidal et al. (2013) |
| PDPTW-Li100 ... Li800 | pickup and delivery, time windows | 56 + 4 x 60 = 296 | 100-840 locations | exact (times 1000) | Li and Lim |
| PCVRPTW | prize-collecting, time windows | 60 | 1000 | dimacs | prize rule of Bulhoes et al. (2018) on Gehring-Homberger |
| MTVRPTWR | several trips, release times | 171 | 100-200 | dimacs | Yang (2023, 2025) |
| SDVRPTW | site-dependent vehicles, time windows | 52 | 48-1008 | exact (times 1000) | Cordeau and Laporte (2001); Vidal et al. (2013) |
| GVRP | customer groups, one visit per group | 22 | 100-1200 | round | Bektas et al. (2011); Freitas et al. (2023) |

## The units of the best-known value

The `Cost` line of a `.sol` file is **not always in the units of the engine**, so the script reads the solution with PyVRP
and evaluates it on the instance read with the same rounding (the column `bks`; the file's line is in `bks_file`):

| Set | `.sol` line | evaluated on the instance | |
|---|---|---|---|
| CVRP, VRPB, PCVRPTW, MTVRPTWR, SDVRPTW, GVRP, PDPTW | equal | equal | same units |
| VRPTW (Solomon, GH) | 776.1 (RC208) | 7761 | times 10 (DIMACS) |
| HFVRP X101-FSMFD | 35,170.24 | 3,517,234 | times 100 (the unit costs of the instances are multiplied by 100); the file's value is 0.006 % lower, the cause was not investigated |
| MDVRPTW PR11A | 6,655,548 | 66,358 | **not a scale**: 100 times larger, and the file's value divided by 100 is 0.3 % above the cost of the same routes in our units; the cause was not investigated. The file's value would give every gap as -99 %. |

The evaluation also shows that the published solution is feasible on the instance as the engine reads it (the script leaves
the best-known value empty when it is not). For MDVRPTW the BKS used is therefore the cost of the published routes in the
rounding of the engine (distances times 10, truncated), not the figure of the file or of the paper.

## Quick look: 53 instances, one seed, 50 iterations per customer

This was the first check of the pipeline and the units, before the full sweep; it is a sample, not a statistic (the
full sweep below supersedes it). `python3 -I scripts/benchmark_sets.py run --seeds 1 --iters-per-customer 50 --jobs 2` with `--limit`, in two passes: first
`--limit 2` with the earlier rule (the first and the last file of every set in alphabetical order: for CVRP, HFVRP and VRPB these
are the 1000-customer instances, for the pickup-and-delivery sets `lc1_*_1` and `lrc2_*_9`), then, after the rule was changed to
sizes, `--limit 3` (smallest, middle, largest by customers) for every set except the three largest pickup-and-delivery sizes.
Native binary, two jobs at a time on two cores (times are about 10-25 % longer than on an idle core). Gap in % to the BKS (0 = equal).
The data are in `docs/data/benchmarks-quicklook.csv`; `benchmark_sets.py summary` makes the per-set table.

| Set | Instance | Customers | Iterations | Gap % | Seconds |
|---|---|---|---|---|---|
| CVRP | X-n101-k25 | 100 | 5,000 | +0.47 | 2 |
| CVRP | X-n336-k84 | 335 | 16,750 | +1.25 | 11 |
| CVRP | X-n979-k58 | 978 | 48,900 | +1.63 | 60 |
| CVRP | X-n1001-k43 | 1000 | 50,000 | +1.74 | 41 |
| HFVRP | X101-FSMFD | 100 | 5,000 | +1.99 | 2 |
| HFVRP | X336-FSMF | 335 | 16,750 | +1.63 | 17 |
| HFVRP | X979-HVRP | 978 | 48,900 | +1.84 | 82 |
| HFVRP | X1001-FSMF | 1000 | 50,000 | +5.25 | 48 |
| VRPB | X-n524-50-k125 | 523 | 26,150 | +0.90 | 21 |
| VRPB | X-n716-80-k28 | 715 | 35,750 | +1.28 | 28 |
| VRPB | X-n979-80-k47 | 978 | 48,900 | +1.35 | 60 |
| VRPB | X-n1001-50-k22 | 1000 | 50,000 | +2.35 | 44 |
| VRPB | X-n1001-80-k34 | 1000 | 50,000 | +1.88 | 41 |
| VRPTW-Solomon | C101 | 100 | 5,000 | +0.00 | 1 |
| VRPTW-Solomon | R112 | 100 | 5,000 | +0.97 | 2 |
| VRPTW-Solomon | RC208 | 100 | 5,000 | +0.00 | 2 |
| VRPTW-GH1000 | C1_10_1 | 1000 | 50,000 | +0.00 | 35 |
| VRPTW-GH1000 | R2_10_1 | 1000 | 50,000 | +0.46 | 47 |
| VRPTW-GH1000 | RC2_10_9 | 1000 | 50,000 | +2.13 | 44 |
| MDVRPTW | PR11A | 360 | 18,000 | +2.05 | 13 |
| MDVRPTW | PR19A | 700 | 35,000 | +3.18 | 36 |
| MDVRPTW | PR24B | 960 | 48,000 | +3.56 | 59 |
| PDPTW-Li100 | lr108 | 100 | 5,000 | +0.00 | 4 |
| PDPTW-Li100 | lrc208 | 102 | 5,100 | +0.00 | 9 |
| PDPTW-Li100 | lc103 | 104 | 5,200 | +0.00 | 4 |
| PDPTW-Li100 | lc101 | 106 | 5,300 | +0.00 | 3 |
| PDPTW-Li100 | lr102 | 110 | 5,500 | +0.00 | 3 |
| PDPTW-Li200 | lr2_2_6 | 200 | 10,000 | +0.00 | 26 |
| PDPTW-Li200 | lrc2_2_9 | 202 | 10,100 | +0.00 | 27 |
| PDPTW-Li200 | lc1_2_3 | 206 | 10,300 | +0.00 | 8 |
| PDPTW-Li200 | lc1_2_1 | 212 | 10,600 | +0.00 | 7 |
| PDPTW-Li200 | lrc1_2_5 | 214 | 10,700 | +0.00 | 10 |
| PDPTW-Li400 | lrc2_4_9 | 406 | 20,300 | +0.00 | 64 |
| PDPTW-Li400 | lc1_4_1 | 422 | 21,100 | +0.00 | 15 |
| PDPTW-Li600 | lrc2_6_9 | 604 | 30,200 | +0.00 | 136 |
| PDPTW-Li600 | lc1_6_1 | 630 | 31,500 | +0.00 | 28 |
| PDPTW-Li800 | lrc2_8_9 | 806 | 40,300 | +0.00 | 175 |
| PDPTW-Li800 | lc1_8_1 | 840 | 42,000 | +0.00 | 46 |
| PCVRPTW | C1_10_1 | 1000 | 50,000 | +2.28 | 17 |
| PCVRPTW | R2_10_1 | 1000 | 50,000 | +0.87 | 28 |
| PCVRPTW | RC2_10_9 | 1000 | 50,000 | +1.37 | 34 |
| MTVRPTWR | C201R0.25 | 100 | 5,000 | +0.25 | 5 |
| MTVRPTWR | C2_2_02R0.5 | 200 | 10,000 | +3.08 | 14 |
| MTVRPTWR | RC2_2_10R0.75 | 200 | 10,000 | +1.58 | 14 |
| SDVRPTW | PR01 | 48 | 2,400 | +0.00 | 1 |
| SDVRPTW | PR12A | 480 | 24,000 | +2.47 | 25 |
| SDVRPTW | PR24B | 960 | 48,000 | +3.86 | 95 |
| SDVRPTW | PR23 | 1008 | 50,400 | +4.68 | 98 |
| GVRP | M-n101-k10-C34-V4 | 100 | 5,000 | +0.00 | 1 |
| GVRP | M-n200-k16-C67-V6 | 199 | 9,950 | +0.00 | 3 |
| GVRP | G-n262-k25-C131-V12 | 261 | 13,050 | +1.39 | 11 |
| GVRP | L-560-C113-R5 | 560 | 28,000 | +1.54 | 6 |
| GVRP | L-1200-C241-R5 | 1200 | 60,000 | +1.82 | 35 |

How to read it:

* **Pickup and delivery**: all 16 sampled instances (five each of Li100 and Li200, two each of the others) equal the BKS to the last
  unit, including the families `lr` and `lrc1` of the 100- and 200-request sizes. The largest, `lrc2_8_9` (403 requests), was run with a second
  seed (40,300 iterations): the same cost as seed 1. After 5,000 iterations the same instance ends 5 % above. I did not investigate why these
  instances are so easy for this search, so read it as "equal on this sample", not as a result for the whole set of 296.
  The full sweep shows that it does not hold for the larger sizes: 55 of 56 (Li100), 52 of 60 (Li200), 33 of 60 (Li400),
  25 of 60 (Li600) and 19 of 60 (Li800) instances have the BKS as their best of five seeds.
* One seed per instance and one budget: the table says nothing about the spread between seeds.
* The costs of the large instances are not converged at 50 iterations per customer; the gap shrinks with the budget (seed 1 on the
  1000-customer prize-collecting instance C1_10_1: +38.0 % after 6,000 iterations, +18.5 % after 20,000, +9.6 % after 30,000, +2.3 % after 50,000).

## Parallel runs ("Parallel runs" box)

`python3 -I scripts/multistart_experiment.py --native build/native/native_solve --instances Instances --tests pyvrp-src/tests/data`
runs the engine with 8 seeds and 6,000 iterations on four 100-customer instances and takes every subset of seeds. The mean
gap of the best of k runs to the BKS in % (the costs of the seeds are in `docs/data/multistart-costs.csv`):

| Instance | Best known | 1 run | best of 2 | best of 4 | best of 8 |
|---|---|---|---|---|---|
| CVRP X-n101-k25 | 27,591 | +0.54 | +0.24 | +0.08 | +0.02 |
| VRPTW RC208 | 7,761 | +0.76 | +0.31 | +0.04 | +0.00 |
| VRPB X-n101-50-k13 | 19,033 | +0.16 | +0.13 | +0.11 | +0.09 |
| MTVRPTWR C201R0.25 | 15,006 | +0.96 | +0.72 | +0.50 | +0.25 |

At the same wall time, k parallel runs are on average better than one run, by an amount that depends on the instance. The same
work used differently, on one seed (so only an indication): one run with **four times** the iterations (24,000) ended at
0.00 / 0.00 / 0.13 / 0.25 % on the four instances, against 0.08 / 0.04 / 0.11 / 0.50 % for the best of four runs of 6,000. When you can
wait, a longer single run was the better use of the same CPU time on three of the four; parallel runs are for the case
that the wall time is what you have and the cores are idle. A run does not become faster.

## Full sweep (15 December 2026, cluster)

All 1,035 instances, seeds 1 to 5, 50 iterations per customer (at least 1,000), one thread per run, 32 tasks of a Grid Engine
job array (`scripts/cluster/`, run `full-20261215`). Engine: PyVRP v0.14.1 (commit `a1a9a700`, unchanged) with the C++ search loop of
this repository, built with gcc 13.4 (static libstdc++); instances: PyVRP/Instances commit `7474b068`; repository commit `505830e`
at the start. 5,175 runs; all feasible, none with an error, none below the BKS. Wall time 5 h 52 min, 150.5 CPU hours
(the estimate made before the run was about 145 h; the first estimate on this page, 48 h for five seeds from the speeds of
the development machine, was 3.1 times too low: the cluster nodes were 2.6 to 3.8 times slower in a smoke test and were shared with
other jobs).

Gap in % to the BKS (units of the engine, see above). "Best of 5" is the best cost of the five seeds of an instance (a multi-start
statistic, not the result of one run); "single seed" is the mean over all 5,175 single runs of the set. The columns "= BKS" and
"within 1 %" count instances whose best of five is equal to the BKS or at most 1 % above. The largest gap is the worst instance
of the set (best of five). Speed is the mean of iterations per second over the runs of the set on these nodes.

| Set | Instances | Best of 5, mean | Single seed, mean | = BKS | within 1 % | Largest gap | Iterations/s | CPU hours |
|---|---|---|---|---|---|---|---|---|
| CVRP | 100 | +0.77 | +0.98 | 2 | 68 | +2.53 | 536 | 7.5 |
| HFVRP | 100 | +1.53 | +1.93 | 0 | 22 | +4.54 | 423 | 9.3 |
| VRPB | 90 | +1.13 | +1.36 | 0 | 38 | +2.86 | 299 | 17.6 |
| VRPTW-Solomon | 56 | +0.18 | +0.36 | 36 | 53 | +1.55 | 827 | 0.5 |
| VRPTW-GH1000 | 60 | +1.68 | +2.05 | 2 | 19 | +4.75 | 287 | 15.3 |
| MDVRPTW | 28 | +2.52 | +3.01 | 0 | 0 | +3.60 | 317 | 4.6 |
| PDPTW-Li100 | 56 | +0.00 | +0.04 | 55 | 56 | +0.15 | 342 | 1.5 |
| PDPTW-Li200 | 60 | +0.04 | +0.12 | 52 | 60 | +0.59 | 235 | 4.5 |
| PDPTW-Li400 | 60 | +0.34 | +0.56 | 33 | 51 | +2.87 | 191 | 11.3 |
| PDPTW-Li600 | 60 | +0.46 | +0.76 | 25 | 47 | +2.65 | 149 | 22.1 |
| PDPTW-Li800 | 60 | +0.68 | +0.98 | 19 | 42 | +2.50 | 136 | 32.1 |
| PCVRPTW | 60 | +0.87 | +1.22 | 1 | 40 | +2.52 | 600 | 7.9 |
| MTVRPTWR | 171 | +2.42 | +2.89 | 0 | 20 | +6.06 | 252 | 7.8 |
| SDVRPTW | 52 | +2.29 | +2.90 | 4 | 11 | +4.23 | 334 | 7.7 |
| GVRP | 22 | +0.68 | +1.17 | 6 | 16 | +1.68 | 1207 | 0.8 |
| **All** | **1,035** | **+1.16** | **+1.48** | **235** | **543** | | | **150.5** |

The table is in `docs/data/benchmarks-fullsweep-summary.csv`. The two means of the last row are weighted by the number of
instances and computed from this table (not printed by the script). The per-run file of the sweep (5,175 rows) is on the cluster and is
not in this repository; the table was typed from the printed output of `benchmark_sets.py summary --detail`.

The largest gaps (best of five): MTVRPTWR RC2_2_01R0.25 (200 customers) +6.06 %, R2_2_01R0.75 +5.92 %, R2_2_05R0.25 +5.55 %;
VRPTW-GH1000 RC2_10_4 +4.75 %; HFVRP X916-FSMFD +4.54 %. Ten of the twelve largest gaps are MTVRPTWR instances with 100 to 200
customers. The cause was not investigated.

**More seeds.** Mean gap of the best of the first k seeds (k = 1 is seed 1) and the spread between the seeds (maximum minus minimum
cost, as % of the BKS, mean over the instances of the set):

| Set | k = 1 | k = 3 | k = 5 | Spread |
|---|---|---|---|---|
| CVRP | +0.99 | +0.82 | +0.77 | 0.47 |
| HFVRP | +1.86 | +1.63 | +1.53 | 0.87 |
| VRPB | +1.32 | +1.19 | +1.13 | 0.50 |
| VRPTW-Solomon | +0.33 | +0.23 | +0.18 | 0.40 |
| VRPTW-GH1000 | +2.06 | +1.82 | +1.68 | 0.77 |
| MDVRPTW | +2.99 | +2.58 | +2.52 | 1.01 |
| PDPTW-Li100 | +0.02 | +0.00 | +0.00 | 0.08 |
| PDPTW-Li200 | +0.10 | +0.05 | +0.04 | 0.18 |
| PDPTW-Li400 | +0.51 | +0.39 | +0.34 | 0.54 |
| PDPTW-Li600 | +0.70 | +0.51 | +0.46 | 0.72 |
| PDPTW-Li800 | +1.03 | +0.75 | +0.68 | 0.69 |
| PCVRPTW | +1.23 | +0.94 | +0.87 | 0.77 |
| MTVRPTWR | +2.89 | +2.51 | +2.42 | 0.97 |
| SDVRPTW | +3.04 | +2.47 | +2.29 | 1.29 |
| GVRP | +1.15 | +0.79 | +0.68 | 1.19 |

The gain of each further seed gets smaller (from the fourth to the fifth seed 0.02 to 0.10 percentage points). The spread
between seeds is of the same size as the remaining gap in several sets (GVRP 1.19 against 0.68, MDVRPTW 1.01 against 2.52):
the result of a single run on one instance is noisy and should not be read as a ranking of single instances.

**By size** (best of five, all sets together): up to 300 customers +1.15 % (459 instances), 301 to 600 +1.11 % (179), above 600
+1.21 % (397). This is confounded by the sets (the 171 MTVRPTWR instances have 100 to 200 customers and a large gap; the
pickup-and-delivery sets are large and near the BKS). For the size within each set, `benchmark_sets.py summary --detail` prints a
table "Per set and size" (since commit `8159c1b`); it has not been run on the sweep yet.

### What the numbers do not say

* The budget is a number of iterations, not a time. It makes the result reproducible on any machine (the same costs were
  obtained on the development machine and on the cluster in the smoke test and the parity runs), but an iteration costs very different times in different sets (136
  to 1,207 per second above), so "50 iterations per customer" is not an equal time, and the table cannot be compared with results of
  other solvers that were given a time limit. A comparison with another heuristic needs the same CPU time on the same machine.
* One machine type, nodes shared with other jobs: the seconds of the runs (column `sec` of the per-run file) are indicative.
* The BKS are those of the PyVRP/Instances repository, re-evaluated in the units of the engine; I did not verify that they are
  the latest published values. For MDVRPTW the file values and our units differ by more than a scale (see above), and a gap of
  +2.5 % there depends on the BKS being right in our units.
* The engine was compared with the Python PyVRP only on RC208, PR11A and X-n101-k25 (two seeds, 1,000 iterations, identical
  costs) and in the continuous tests, not on the whole sweep.
* Seeds 1 to 5 are the same for all instances; no significance test was made.
* The largest gaps are in the sets where the budget per customer is the same as elsewhere; whether they close with a longer
  run was not measured yet (the earlier test on one prize-collecting instance shows the gap shrinking with the budget).

### Cost of a longer budget

Measured on this sweep, five seeds: 150.5 CPU hours at 50 iterations per customer. The time grows about linearly with the
iterations (an assumption, not measured): 500 iterations per customer on all sets would be about 1,500 CPU hours; the five
sets with the largest gaps (MTVRPTWR, SDVRPTW, MDVRPTW, HFVRP, VRPTW-GH1000: 44.7 CPU hours at 50) about 450 CPU hours.

## Planned runs: 500 iterations per customer, ten seeds (written on 17 December 2026, before the results)

The plan is written down before the runs finish, so that nothing is chosen after seeing the results.

* **Budget and checkpoints.** 500 iterations per customer (at least 1,000), with the best cost and the engine seconds recorded at
  50, 100, 200 and 500 iterations per customer in the same run (`native_solve ... checkpoints=...`). The cost at a checkpoint is the
  cost of a run with that budget and the same seed (tested), so the 50-iteration column of these runs must equal the sweep above
  for the seeds 1 to 5 (`benchmark_sets.py compare`); a difference would be a fault and is reported.
* **Seeds.** Ten seeds, 1 to 10, fixed in advance, the same for every instance and set. All ten runs of every instance are kept and
  reported; no run is dropped or replaced. The seeds are in the column `seed` of every result file, and the engine is deterministic
  for a given instance, seed and iteration count, so each row can be reproduced. Five seeds were not enough to estimate the
  variation between runs (the spread of the five seeds was 0.4 to 1.3 percentage points, of the size of the remaining gap in several
  sets); ten is a common choice when stochastic heuristics are compared, not a statistical threshold, and I did not check a specific source for it
  (guidance on reporting: "Good laboratory practice for optimization research", Journal of the Operational Research Society 67, 676-689, 2016, as
  cited by Vidal (2022); I have not read it).
* **What is reported.** The main figure is the mean over the ten seeds of the single runs (what one run delivers), with the standard
  deviation between seeds; the best of the ten is reported as a second figure (a multi-start result, not the result of one run).
  Gaps are relative to the BKS as evaluated in the engine's units (see above).
  `scripts/seed_stats.py` computes these numbers (also the mean over the seeds of the set mean, with its standard deviation between
  seeds, and the standard deviation between seeds within an instance) for every checkpoint; only instances that have a feasible result for
  every one of the ten seeds are counted, and the table says how many that is:
  `python3 scripts/seed_stats.py 'work/runs/hard-500-*/results-*.csv' 'work/runs/rest-500-*/results-*.csv' --seeds 1-10 --csv-out seed-stats.csv`.
* **Sets and runs.**

| Tag | Sets | Seeds | Expected runs | Estimated CPU hours (not measured) |
|---|---|---|---|---|
| `hard-500-20261217` | MTVRPTWR, SDVRPTW, MDVRPTW, HFVRP, VRPTW-GH1000 | 1-5 | 2,055 | about 447 |
| `hard-500-s06-10` | the same five sets | 6-10 | 2,055 | about 447 |
| `rest-500-s01-05` | CVRP, VRPB, PCVRPTW, GVRP, VRPTW-Solomon, PDPTW-Li100 ... Li800 | 1-5 | 3,120 (624 instances) | about 1,058 |
| `rest-500-s06-10` | the same ten sets | 6-10 | 3,120 | about 1,058 |

  The estimates are ten times the CPU hours of the 50-iteration sweep for the same sets and seeds, assuming the time grows linearly with
  the iterations.
* **Software.** Repository commit `bb8c5d62` (the cluster scripts changed afterwards, the engine and the runner did not), PyVRP v0.14.1
  (`a1a9a700`), instances commit `7474b068`, `native_solve` sha256 `7e900ae000dae5cf6992a89ace041db539fc432d7c8b450010d1ccf1c31e308d`
  (built with gcc 13.4.0 on the cluster), one thread per run, the time limit of a single run 43,200 s, except for the first run (`hard-500-20261217`), which
  has the default of 7,200 s (a run that reaches the limit is recorded as an error and is not repeated when the run is continued).
* **Reproducing.** `SETS="..." SEEDS="..." IPC=500 CHECKPOINTS="50 100 200 500" TAG=... bash scripts/cluster/submit.sh full 32 32`
  (`scripts/cluster/README.md`), then `submit.sh collect TAG`. The result files will be added to `docs/data/` when the runs are finished.
