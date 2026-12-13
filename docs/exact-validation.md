# Exact solution: validation

What was compared, and with what. The model is `app/assets/exact.js` (VRPTW: two-index vehicle-flow formulation, the vehicle-indexed network-flow model of Kallehauge et al. 2005, chapter 3, section 2, with the vehicle index summed out, and the load constraints with big-M as in Ropke, Cordeau and Laporte 2007, equations 12 and 13; PDPTW: PDPTW1 of Ropke, Cordeau and Laporte 2007, with the precedence inequalities replaced by a unit flow from each pickup to its delivery). The solver is HiGHS 1.16.0 (WebAssembly build of highs-js).

## 1. Enumeration (`wasm/test/exact.test.mjs`)

64 random instances (`--long`; 22 without it): VRPTW and PDPTW, closed and open routes, rounding rules `round`, `dimacs` and `exact`, feasible and infeasible cases. The optimum of the model equals the cost of the best of all orders of visits cut into routes (brute force, with an independent route checker). With the pairing flow switched off the test fails, so it does exercise the pairing.

## 2. Native HiGHS (`scripts/check_exact_lp.py`)

The LP files that the page writes (`--lp-dir`) were solved by the native HiGHS (Python package `highspy`): 17 of 17 optima equal those of the WebAssembly solver.

## 3. Solomon's 25-customer problems (`scripts/solomon25_table.py`)

The first 25 customers of the 100-customer problems, rounding `dimacs` (distance times 10, truncated, so values have one decimal). Published values: Kohl et al. (1999), Tables II to IV, and Kallehauge, Larsen, Madsen and Solomon (2005), Tables 3.4 to 3.6, as named in the Source column; the vehicle counts are those of the tables. HiGHS in Node, one thread, limit 60 s per problem, one core of an Intel Xeon at 2.3 GHz in a two-core cloud container. Times depend on the machine.

| Instance | Vehicles | Optimum here | Published | Source | Time (s) | Search nodes |
|---|---|---|---|---|---|---|
| C101.25 | 3 | 191.3 | 191.3 (3 veh.) | Kohl et al. 1999, Table III | 0.13 | 1 |
| C102.25 | 3 | 190.3 | 190.3 (3 veh.) | Kohl et al. 1999, Table III | 1.31 | 31 |
| C104.25 | 3 | 186.9 | 186.9 (3 veh.) | Kohl et al. 1999, Table III | 58.25 | 18131 |
| C105.25 | 3 | 191.3 | 191.3 (3 veh.) | Kohl et al. 1999, Table III | 0.02 | 1 |
| C106.25 | 3 | 191.3 | 191.3 (3 veh.) | Kohl et al. 1999, Table III | 0.01 | 1 |
| C107.25 | 3 | 191.3 | 191.3 (3 veh.) | Kohl et al. 1999, Table III | 0.03 | 1 |
| C201.25 | 2 | 214.7 | 214.7 (2 veh.) | Kallehauge et al. 2005, Table 3.5 | 0.01 | 1 |
| C202.25 | 2 | 214.7 | 214.7 (2 veh.) | Kallehauge et al. 2005, Table 3.5 | 2.39 | 220 |
| C204.25 | 2 | 221.1 | 213.1 (1 veh.) | Kallehauge et al. 2005, Table 3.5 | 60.01 | 17777 |  <- time limit, lower bound 188.6
| C205.25 | 2 | 214.7 | 214.7 (2 veh.) | Kallehauge et al. 2005, Table 3.5 | 0.12 | 1 |
| C206.25 | 2 | 214.7 | 214.7 (2 veh.) | Kallehauge et al. 2005, Table 3.5 | 0.49 | 1 |
| C207.25 | 2 | 214.5 | 214.5 (2 veh.) | Kallehauge et al. 2005, Table 3.5 | 9.38 | 2436 |
| C208.25 | 2 | 214.5 | 214.5 (2 veh.) | Kallehauge et al. 2005, Table 3.5 | 2.97 | 39 |
| R101.25 | 8 | 617.1 | 617.1 (8 veh.) | Kohl et al. 1999, Table II | 0.01 | 1 |
| R201.25 | 4 | 463.3 | 463.3 (4 veh.) | Kallehauge et al. 2005, Table 3.4 | 0.05 | 1 |
| RC101.25 | 4 | 461.1 | 461.1 (4 veh.) | Kohl et al. 1999, Table IV | 0.26 | 1 |
| RC102.25 | 3 | 351.8 | 351.8 (3 veh.) | Kohl et al. 1999, Table IV | 3.34 | 710 |
| RC201.25 | 3 | 360.2 | 360.2 (3 veh.) | Kallehauge et al. 2005, Table 3.6 | 0.11 | 1 |
| RC202.25 | 3 | 338.0 | 338.0 (3 veh.) | Kallehauge et al. 2005, Table 3.6 | 60.01 | 24284 |  <- time limit, lower bound 279.0
17/19 equal to the published optimum

All 19 published values and vehicle counts were checked against those tables (they were first entered from the literature, and this check replaced the dagger that marked them). An independent search with PyVRP on the same 25 customers reached the same distance with the same number of routes in all 19 cases. C104.25 needed 58 s. RC202.25 reached the published value but did not prove it within the limit (the lower bound stays far below, a known weakness of big-M formulations with wide time windows), and C204.25 stopped at 221.1 against the published 213.1. The page reports such cases as "Time limit" with the lower bound and the gap, never as optimal.

Reproduce: `python3 -I scripts/solomon25_table.py --instances <PyVRP/instances> --app app --seconds 60`.

The first 50 customers of three Solomon problems (same settings, one run each, limit 60 s): C101.50 optimal 362.4 with 5 routes in 0.4 s, R101.50 optimal 1044.0 with 12 routes in 0.1 s, RC101.50 optimal 944.0 with 8 routes in 22 s. Only C101.50 (362.4) has been compared with a published table that was read (Kohl et al. 1999); the other two equal the values that are usually quoted for these problems and were not looked up in a table for this document.

## 4. Pickup and delivery

`lc101` of Li and Lim (53 requests, the whole instance): optimum 828.937 in about 10 s (264k variables before preprocessing), equal to the best known value. `lc101-25` (first 25 requests): 360.239. Shorter prefixes of 12, 20, 25, 30, 40 requests: 0.5 s to 3 s.

## 5. PyVRP against the optimum (`scripts/check_exact_vs_pyvrp.py`)

PyVRP 0.14.1 (the engine this site compiles to WebAssembly), 8 s per run, one seed. Equal to the optimum on C1_2_1 (25, 60, 100 customers), R1_2_1 (60), RC1_2_1 (60, 100) and lc101 (12, 20, 25 requests). On R1_2_1 with 100 customers PyVRP ended at 28869 against the optimum 28820 (0.17 % above). The script fails when the heuristic is below the "optimum", which would mean the model is wrong.

## 6. Hard cases

RC208 (wide time windows), first 8 customers: 1.1 s; 10: 15.5 s (optimum 137.5); 12: 82.8 s (142.9); 15: not proven in 120 s (best 159.0, bound 132.1). The card therefore limits instances to 50 customers or 25 requests and always shows the lower bound.
