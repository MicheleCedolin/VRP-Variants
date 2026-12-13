# OVRP: how to impose the fleet size (small experiment, second run)

Question: the app minimises the number of vehicles first by adding a large cost M to every vehicle that is used. Does this cost the quality of the distance, compared with other ways to put the fleet first?

Setup: six open-VRP instances (Christofides p05, p07, p10, p13; Golden pr03, pr07), native engine built from the sources of the repository, seeds 1 and 2, a target of 20 s per run, the best known values of Vidal et al. (2014) as reference. One run at a time on a two-core machine (`scripts/ovrp_benchmark.py --seconds 20 --jobs 1 --only p05 p13 pr07 p07 p10 pr03 --seed S --mode ... --m-scale ... --out ...`), then `scripts/fleet_experiment_table.py DIR`. The instance files come from the authors' pages and are not in this repository.

This replaces the first run of this experiment (two runs at the same time on two cores, so run times were disturbed); the order of the configurations is the same in both runs, the numbers differ in detail (the earlier table is in the git history).

**Caveat 1, the budget is not equal.** Each run gets a number of iterations calibrated from two short runs (100 and 400 iterations) to last about 20 s. Later iterations cost more or less than the first ones, so the real run times were 10 to 36 s, and they differ between the configurations: mean 24 s with M as in the app, 19 s with M x 0.05, 14 s with the fleet as a limit, 16 s two-stage (mean iterations 41k, 46k, 29k and 25k). The configuration with the largest budget (M as in the app) is the one with the worst distances, so the budget does not explain the ranking, but this is an iteration-budget comparison, not an equal-time one. A clean equal-time comparison needs a time limit in the native driver (not there yet).

**Caveat 2, it is small.** Six instances, two seeds, one machine; the means below are over different subsets of runs (only runs that reached the best known fleet have a comparable distance). Read the table as an indication, not as a measurement.

| Configuration | p05 | p07 | p10 | p13 | pr03 | pr07 | fleet = best known | mean gap, equal fleet | run time (s) |
|---|---|---|---|---|---|---|---|---|---|
| Fewer vehicles first, M as in the app (`--mode fleet-first --m-scale 1`) | +8.4 / +7.4 | +1.4 / +0.8 | +1.1 / +0.3 | -0.2* / +5.6 | +2.0 / +2.0 | +6.8 / +6.4 | 11 of 12 | +3.85 | 12 to 36, mean 24 |
| Fewer vehicles first, M x 0.05 (`--mode fleet-first --m-scale 0.05`) | +1.2 / +2.3 | +1.4 / +2.5 | +0.0 / +0.0 | -0.1* / -0.3* | +0.8 / +0.4 | +2.7 / +3.3 | 10 of 12 | +1.46 | 14 to 24, mean 19 |
| Fleet of the literature as a hard limit, no M (`--mode cap --m-scale 1`) | +4.0 / +3.5 | -0.0 / +2.2 | +0.9 / +1.2 | +2.0 / +2.4 | +0.2 / +0.6 | +1.0 / +0.4 | 12 of 12 | +1.54 | 10 to 19, mean 14 |
| Two-stage: 30 % fewer vehicles first, then that fleet as a limit (`--mode two-stage --m-scale 1`) | +4.9 / +4.2 | -2.5* / -2.5* | +0.8* / +0.7 | -0.3* / -0.1* | +0.2 / +0.6 | +1.2 / +1.2 | 7 of 12 | +1.85 | 14 to 19, mean 16 |

Gap = distance above the best known distance, in % (seed 1 / seed 2). * = more or fewer vehicles than the best known fleet; the distance is then not comparable.

Paired by instance and seed, over the runs in which both configurations reached the best known fleet (distance gap of the configuration minus gap of the fleet-as-limit run, in percentage points):

| Configuration | common runs | mean difference | median | limit better in |
|---|---|---|---|---|
| M as in the app | 11 | +2.35 | +1.82 | 9 of 11 |
| M x 0.05 | 10 | +0.05 | +0.04 | 5 of 10 |
| Two-stage | 7 | +0.28 | +0.19 | 6 of 7 |

Reading:

- With M as in the app the fleet equals the best known in 11 of 12 runs, but the distance is on average 3.9 % above the best known (2.4 percentage points worse than imposing the fleet as a limit, in the same instances and seeds), although this configuration had the largest iteration budget.
- Imposing the best known fleet as a limit, with no M, reaches that fleet in all 12 runs, with a mean gap of 1.5 % and the smallest budget. It needs the fleet size in advance, which the literature gives for benchmark instances but a user usually does not have.
- A smaller M (x 0.05) is as good as the limit in distance where it reaches the best known fleet (paired difference 0.05 points, 10 runs), but it reached it in 10 of 12 runs only (p13 needs 12 vehicles instead of 11 in both seeds), so the strict order "vehicles first" is not guaranteed.
- The two-stage search, as implemented here (30 % of the time to find a fleet, the rest with that fleet as a limit), reached the best known fleet in 7 of 12 runs: the first stage often ends with more vehicles than the best known, and the second stage keeps them.

Decision: the app keeps M for "Fewer vehicles first", because it needs no knowledge of the fleet size and keeps the order of the goals exact. The new box "Maximum number of vehicles" is the "limit" row for users who know their fleet. A smaller M or a better two-stage method are not implemented; a fair comparison of them needs a time limit in the native driver.
