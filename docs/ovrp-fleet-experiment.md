# OVRP: how to impose the fleet size (small experiment)

Question: the app minimises the number of vehicles first by adding a large cost M to every vehicle that is used. Does this cost the quality of the distance, compared with other ways to put the fleet first?

Setup: six open-VRP instances (Christofides p05, p07, p10, p13; Golden pr03, pr07), native engine, seeds 1 and 2, a target of 20 s per run, the best known values of Vidal et al. (2014) as reference. Run with `scripts/ovrp_benchmark.py --seconds 20 --jobs 2 --only p05 p13 pr07 p07 p10 pr03 --seed S --mode ...`; the instance files come from the authors' pages and are not in this repository.

**Caveat.** The iteration budget of each run is calibrated from two short runs, and two runs shared the two cores, so the real run times varied between 9 and 55 s (columns below). The modes were therefore not given exactly equal time. Read the table as an indication, not as a measurement; a clean comparison needs one run at a time and a fixed number of iterations.

Gap = distance above the best known distance, in % (seed 1 / seed 2). A star marks a run that used more vehicles than the best known fleet, whose distance is then not comparable.

| Configuration | p05 | p07 | p10 | p13 | pr03 | pr07 | fleet = best known | mean gap, equal fleet |
|---|---|---|---|---|---|---|---|---|
| Fewer vehicles first, M as in the app (`--mode fleet-first --m-scale 1`) | +8.4 / +7.4 | +2.1 / +0.8 | +0.8* / +0.3 | -0.2* / -0.1* | +2.0 / +2.2 | +6.8 / +6.4 | 9 of 12 | +4.06 |
| Fewer vehicles first, M x 0.05 (`--mode fleet-first --m-scale 0.05`) | +1.9 / +8.9 | +2.8 / +4.5 | +0.0 / +0.0 | -0.1* / -0.3* | +0.8 / +0.4 | +2.7 / +3.3 | 10 of 12 | +2.51 |
| Fleet of the literature as a hard limit, no M (`--mode cap`) | +5.4 / +6.8 | -0.0 / +2.2 | +0.9 / +2.5 | +2.0 / +2.4 | +0.5 / +0.7 | +0.5 / +1.6 | 12 of 12 | +2.13 |
| Two-stage: 30 % fewer vehicles first, then that fleet as a limit (`--mode two-stage`) | +12.8 / +10.7 | -2.5* / -2.5* | +0.8* / +0.7 | -0.3* / -0.1* | +2.0 / +0.7 | +0.1 / +3.2 | 7 of 12 | +4.34 |

Measured run times: 9.4 to 54.9 s.

Reading:

- With M as in the app the fleet equals the best known in 9 of 12 runs and the distance is on average 4.1 % above the best known in those runs.
- Imposing the best known fleet as a limit without any M reaches that fleet in all 12 runs, with a mean gap of 2.1 %. It needs the fleet size in advance, which the literature gives for benchmark instances but a user usually does not have.
- A smaller M (x 0.05) is inconsistent: better on some instances, worse on others, and the strict order "vehicles first" is no longer guaranteed.
- The two-stage search, as implemented here (30 % of the time to find a fleet, the rest with that fleet as a limit), was not better: the first stage often ends with more vehicles than the best known, and the second stage then keeps them.

Decision: the app keeps M, because it needs no knowledge of the fleet size and keeps the order of the goals exact. A mode with a given maximum number of vehicles (the "cap" row) is the natural next step for users who know their fleet; a better two-stage method would first need a clean, equal-time comparison.
