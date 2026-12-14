# Benchmarks: best-known solutions and parallel runs

What has been run, what it shows, and what has not been run yet. Everything here can be reproduced with the scripts named
in each section; the numbers of the tables are in `docs/data/`.

## In short

* The engine was compared with the best-known solutions (BKS) of the **PyVRP benchmark instances**. They cover all problem
  types of the app except the simultaneous pickup and delivery (no benchmark: the example is derived), the open-route
  problem (its own comparison with 24 instances, see the README) and the latency problem (CCVRP instances, own comparison,
  see the README). That is **1,035 instances**; `scripts/benchmark_sets.py` runs them.
* **Only a quick look has been run so far**: 53 of the 1,035 instances, chosen by a rule (below), one seed, 50 iterations per
  customer (a run of 1 to 175 s on one core). It is a sample to check the pipeline and the units, not a statistic.
  The full sweep (about 10 CPU hours per seed at this budget) is meant for a cluster.
* In the sample the engine was feasible on all 53 instances and found the BKS exactly on 22 of them, never a cost below it.
  The others ended 0.25 % to 5.3 % above. The size matters: the mean gap is 0.44 % on the 22 instances
  with at most 300 customers and 2.18 % on the 17 with at least 900, where 50 iterations per customer is a short run.
* Do not read a gap of 1 to 5 % on a 1,000-customer instance as a limit of the method: the BKS of these sets come from long
  runs of strong solvers, and the table says how many iterations were used.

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

`python3 -I scripts/benchmark_sets.py run --seeds 1 --iters-per-customer 50 --jobs 2` with `--limit`, in two passes: first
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

## Full sweep on a cluster (not done yet)

Estimated from the speeds of the quick look (the speeds of the other instances of a set are interpolated by size, so this is an
estimate), at 50 iterations per customer:

| Set | Instances | CPU hours per seed |
|---|---|---|
| CVRP | 100 | 0.7 |
| HFVRP | 100 | 1.0 |
| VRPB | 90 | 1.1 |
| VRPTW (Solomon + GH) | 116 | 0.7 |
| MDVRPTW | 28 | 0.3 |
| PDPTW (Li and Lim, five sizes) | 296 | 4.0 |
| PCVRPTW | 60 | 0.6 |
| MTVRPTWR | 171 | 0.5 |
| SDVRPTW | 52 | 0.6 |
| GVRP | 22 | 0.1 |
| **All** | **1,035** | **about 9.6** |

Five seeds: about 48 CPU hours (about 24 hours on the two cores of the development machine, about 1 hour on 50 cores, more on
older hardware). Ten times the budget (500 iterations per customer): about 480 CPU hours. Both are meant to run as a job array on a
cluster with the static binary (`docs/native-driver.md`); `benchmark_sets.py summary` combines the files of all shards.
