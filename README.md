# VRP-Variants

Browser-based solvers and a Learn guide for **vehicle routing problem (VRP) variants**: time windows, heterogeneous fleets, open routes, multi-depot with time windows and more. Everything is meant to run client-side in the browser (WebAssembly), with a worked explanation of every model next to the solver.

> **Status: early development.** A first browser app is live at <https://michelecedolin.com/VRP-Variants/> (CVRP, VRPTW, multi-depot, heterogeneous fleet, backhauls, pickup and delivery with time windows, open routes, fewer vehicles first; solves in your browser, the instance data stay on your computer). The engine is a C++ port of the PyVRP 0.14.1 solver loop (iterated local search, penalty manager, default operators) on top of the unmodified PyVRP core, with a C API (`wasm/src/pyvrp_engine.h`). At the same seed it reproduces Python PyVRP 0.14.1 iteration by iteration, and the WebAssembly build reproduces the native one. See the `wasm-build` workflow and the `ci-reports` branch.

## How this relates to VRP Solver

[VRP Solver](https://github.com/MicheleCedolin/VRP-Learn) stays the app for the capacitated VRP and the multi-depot VRP, with its validated HGS/HiGHS engines and 31 teaching heuristics. This repository is a separate app for everything else, so the validated core of VRP Solver is not touched and each app has its own version, validation record and citation.

## Scope

| Order | Variant | Open benchmarks (PyVRP/Instances) |
|---|---|---|
| 1 | Open VRP (OVRP) | In the app (open routes, with an option for the usual hierarchical objective: fewer vehicles first, then distance); literature comparison below |
| 2 | VRPTW and MDVRPTW | Solomon, Gehring-Homberger, MDVRPTW; exact solution of small VRPTW and PDPTW instances in the app (HiGHS) |
| 3 | Heterogeneous fleet (HFVRP) | HFVRP |
| 4 | Backhauls (VRPB) and pickup and delivery with time windows (PDPTW) | In the app: VRPB example X-n101-50-k13, PDPTW example lc101 (Li and Lim); the engine reproduces Python PyVRP on lc101, lr101, lrc101, lc201, lr201 and a 200-request instance |
| 5 | Simultaneous pickup and delivery (VRPSPD) | In the app: tables with a demand and a pickup quantity per customer, and the example X-n101-k25-SPD (pickups generated here, not an instance of the literature, no best-known value); the engine reproduces Python PyVRP on it and on SmallVRPSPD |
| 6 | Optional customers with prizes (PCVRPTW) | In the app: tables with a prize column, and the example C1_10_1 (1000 customers, best-known value of PyVRP/Instances); the engine reproduces Python PyVRP on C1_10_1, R2_10_5, RC1_10_3 and OkSmallPrizes |
| 7 | Multiple trips per vehicle and release times (MTVRPTWR) | In the app: tables with a release column and a box for reloading at the depot, and the example C201R0.25 (100 customers, 8 vehicles, best-known value of PyVRP/Instances); a visit to the depot in the middle of a route is shown as "depot". Open routes, fewer vehicles first and the exact solution are not offered for such instances. The engine reproduces Python PyVRP on C201R0.25, RC208R0.5, R211R0.75 and the small test instances with reload depots, multiple trips and release times |
| 8 | Site-dependent vehicles (SDVRPTW) | In the app: the example PR01-SD (48 customers, 4 vehicle types that may each serve only some of the customers, best-known value of PyVRP/Instances; reached in one native run). The routing profiles are the distance matrix with the customers a type may not serve blocked; the blocked value is 2^33 here, not PyVRP's 2^44, because 2^44 overflows a 64-bit integer together with the penalties and made medium instances very slow (see the note in Learn). A table cannot state the allowed customers, so only the example has this feature; fewer vehicles first and the exact solution are not offered. The engine reproduces Python PyVRP on PR01, PR02, PR05 and PR12 (also with open routes on PR01 and PR05) |
| 9 | Client groups (GVRP) | In the app: tables with a group column, and the example M-n101-k10-C34-V4 (100 customers in 30 groups, 4 vehicles; its value 458 is marked optimal in PyVRP/Instances and is reached in one native run). Exactly one customer of every group is visited; the result shows the groups served. The order of the customers inside a group is passed on to the engine (PyVRP's order). Fewer vehicles first and the exact solution are not offered. The engine reproduces Python PyVRP on M-n101-k10-C34-V4, M-n151-k12-C76-V6, G-n262-k25-C88-V9 and L-560-C113-R5 (also with open routes on M-n101-k10-C34-V4 and M-n200-k16-C100-V8) |
| 10 | Latency: sum of the arrival times at the customers (CCVRP) | In the app: the examples CMT1, CMT3 and CMT4 (50, 100 and 150 customers, fleet sizes and best-known values of Zou, Hao and Wu 2024, proved optimal by Damião, Silva and Uchoa 2023), and tables with a "Latency problem" box and a fleet size. This is not PyVRP: PyVRP's cost is a sum over arcs and cannot state it, so a second engine is used, the GRASP + RVND search of [Latency-Location-Routing-Problem](https://github.com/MicheleCedolin/Latency-Location-Routing-Problem) (same author, MIT), vendored unchanged in `wasm/latency` (`PROVENANCE.md` and `SHA256SUMS`; CI checks the hashes) with the settings of that study. Conventions of the CCVRP literature ([CCVRP data](https://github.com/MicheleCedolin/CCVRP)): real Euclidean distances, a fixed number of vehicles, capacity per route, routes always open, no service times. One native run (seed 1, 0.3 s of CPU per customer) reached the proved optimum on CMT1, CMT2 and CMT3 and ended 0.10 % (CMT4), 0.31 % (CMT5), 0.01 % (CMT11) and 0.0001 % (CMT12) above it. The engine reports only when a run ends, so Stop drops the run. Not in the app: one depot only, distances rounded to integers (sets A, B, E, F, M, P), open routes, fewer vehicles first and the exact solution (the [LLRP Solver](https://michelecedolin.github.io/LLRP/) handles several depots and the location decision). The page re-evaluates every returned solution from the coordinates; CI re-evaluates the published solutions of Zou et al. with the page's evaluator and with the code of the CCVRP repository |

Results produced by the WebAssembly port will be reported as results of VRP-Variants, not as results of PyVRP.

## Verify the engine against Python PyVRP

```bash
pip install pyvrp==0.14.1 vrplib
PYVRP_SRC="$PWD/pyvrp-src" wasm/build.sh native build/native   # also builds build/native/native_solve
D=pyvrp-src/tests/data
python3 -I scripts/parity.py --native build/native/native_solve \
  --instance $D/RC208.vrp $D/X115-HVRP.vrp $D/PR11A.vrp --round dimacs --seeds 1 2 --iters 1000
```

`scripts/parity.py` compares, per instance and seed, the per-iteration trace (current, candidate and best penalised cost and feasibility, as in PyVRP's `Statistics`) and the final solution. The exporter (`scripts/export_instance.py`) refuses instances with features the engine does not support yet (optional clients and shipments, release times, groups, reload depots, several routing profiles), so a comparison never silently covers a different problem.

## Parallel runs, native driver, benchmark sets

* **Parallel runs** (box "Parallel runs" of the page): the page starts k runs with the seeds s, s+1, ..., s+k-1 at the same
  time, each in its own worker with its own WebAssembly engine, and shows the best result. No special server headers are
  needed (no shared memory), so it works on GitHub Pages. With an iteration limit it is reproducible: the result is the best
  of the single runs with those seeds, ties to the lower seed (`wasm/test/pool.test.mjs`, `wasm/test/ui-parallel.mjs`; the
  aggregation is `app/assets/pool.js`). The default is one run. The latency problem is always one run. How much k runs gain
  is in [docs/benchmarks.md](docs/benchmarks.md).
* **Native driver**: the same engine as a command-line program, a static Linux x86-64 binary built by the `native-binaries`
  workflow (artifact on every engine change, attached to the GitHub release on a `v*` tag): [docs/native-driver.md](docs/native-driver.md).
* **Benchmark sets**: `scripts/benchmark_sets.py` runs the engine on the sets of the PyVRP benchmark instances (1,035
  instances of eleven problem types) and compares with the best-known solutions evaluated in the engine's own units, in
  shards for a job-array scheduler; results and caveats: [docs/benchmarks.md](docs/benchmarks.md).

## Latency problem (sum of arrival times)

```sh
wasm/latency/build.sh native build/latency-native     # g++ -O3 -std=c++11 -ffp-contract=off: the command-line solver
wasm/latency/build.sh wasm build/latency-wasm         # needs the Emscripten SDK
git clone https://github.com/MicheleCedolin/CCVRP ccvrp-src     # CI pins the commit in the workflow (CCVRP_COMMIT)
node wasm/test/latency.test.mjs app --ccvrp ccvrp-src --bin build/latency-native/llrp_fast --wasm build/latency-wasm
scripts/ci_latency_check.sh build/latency-native/llrp_fast ccvrp-src   # CMT1-CMT4 with the CCVRP repository's own validator
```

The test checks the evaluator and the examples against the original files and the published solutions, and runs the engine
through `app/assets/latency-run.js`, the code the page uses, as a native process and as WebAssembly in Node.

## Exact solution of small instances (VRPTW and PDPTW)

The "Exact solution" card of the app solves a mixed-integer model of the VRPTW (two-index vehicle-flow formulation: the network-flow model of Kallehauge et al. 2005 with the vehicle index summed out) or of the PDPTW (PDPTW1 of Ropke, Cordeau and Laporte 2007, with the precedence inequalities replaced by a flow of one unit from every pickup to its delivery) with [HiGHS](https://highs.dev) in the browser, for up to 50 customers or 25 requests. It shows the lower bound and the gap, can start from the PyVRP solution and writes the model as an LP file. The formulas and the checks are on the Learn page (section "Exact solution"); the code is `app/assets/exact.js`.

```bash
node wasm/test/exact.test.mjs app --long --lp-dir=build/lp   # brute-force enumeration vs the model, 64 random instances
pip install highspy && python3 scripts/check_exact_lp.py build/lp   # the same LP files with the native HiGHS
python3 -I scripts/check_exact_vs_pyvrp.py app/examples/lc101.json 25 360239   # exact optimum vs PyVRP's heuristic
```

Optima of Solomon's 25-customer problems, as in the examples `C101-25`, `R101-25` and `RC101-25`: 191.3 (3 vehicles), 617.1 (8) and 461.1 (4), equal to Kohl et al. (1999). Of 19 such problems, 17 were proved optimal within 60 s and equal to the published optimum; RC202.25 reached the published value without proof and C204.25 did not (table in `docs/exact-validation.md`, `scripts/solomon25_table.py`). The whole `lc101` (53 requests) is solved to optimality in about 10 s with HiGHS in Node: 828.937, the best known value (the app limits the card to 25 requests). HiGHS is MIT-licensed, see `THIRD_PARTY_NOTICES.md`.

## OVRP against the literature (work in progress)

The open VRP is usually reported with a hierarchical objective, fleet size first and then distance, on the 16 Christofides and Fisher instances and the 8 Golden et al. instances; Christofides route-duration limits are multiplied by 0.9 (Vidal et al. 2014, electronic companion, tables 17 and 18, from which the best known values in the script are taken). `scripts/ovrp_benchmark.py` runs the native engine on these files (not included here, download them from the authors' pages) with open routes and "fewer vehicles first".

Single seed, 15 to 60 s per instance: the fleet size equals the best known on 23 of 24 instances (p13 needs 12 instead of 11 vehicles in a 20 s run); among those 23 the distance is within 1 % of the best known on 14 and within 2 % on 21 (mean gap 1.3 %), and clearly worse on p05 (+8.5 %) and pr07 (+6.9 %). On p13 a 65 s run reached 11 vehicles, but with a distance about 6 % above the best known. These are short runs of a general solver with the penalty settings of PyVRP, not the specialised OVRP algorithms of the literature, so they must not be read as new best results. Other ways to put the fleet first (a smaller per-vehicle cost, the best known fleet as a hard limit, a two-stage search) were compared in a small experiment, see [docs/ovrp-fleet-experiment.md](docs/ovrp-fleet-experiment.md); the app keeps the per-vehicle cost for "Fewer vehicles first" and offers the hard limit as the box "Maximum number of vehicles"; the other experiment modes (`--mode two-stage`, `--m-scale`) are not part of the app.

## Build the milestone-0 smoke test

```bash
git clone --depth 1 --branch "$(grep PYVRP_TAG PYVRP_PIN | cut -d= -f2)" https://github.com/PyVRP/PyVRP.git pyvrp-src
PYVRP_SRC="$PWD/pyvrp-src" wasm/build.sh native build/native   # g++ reference
build/native/smoke                                              # prints the reference values
PYVRP_SRC="$PWD/pyvrp-src" wasm/build.sh wasm build/wasm        # needs the Emscripten SDK
node wasm/test/smoke.mjs build/wasm/pyvrp_smoke.mjs <(build/native/smoke)
```

The same steps run in GitHub Actions on every change under `wasm/`.

## License and citation

MIT, see `LICENSE`. Cite this software with `CITATION.cff` (GitHub's "Cite this repository"); the DOI will be added after the first release is archived on Zenodo (`.zenodo.json` holds the metadata). The site works offline once it has been opened online: a service worker (`scripts/make_sw.py`, generated at deploy time) keeps the app files on the device. This project compiles PyVRP (MIT, see `THIRD_PARTY_NOTICES.md`) and, for the latency problem, the author's own solver of the [latency location-routing study](https://github.com/MicheleCedolin/Latency-Location-Routing-Problem) (MIT, see `wasm/latency/PROVENANCE.md`); please also cite Wouda, Lan and Kool (2024), *PyVRP: A High-Performance VRP Solver Package*, INFORMS Journal on Computing 36(4), [doi:10.1287/ijoc.2023.0055](https://doi.org/10.1287/ijoc.2023.0055).

Author: Michele Cedolin, [michelecedolin.com](https://michelecedolin.com).
