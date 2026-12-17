# wasm-build run 32

- repository commit: 7c00f7d2fe6f36dd54174a6edbeb9137e0837ca1
- PyVRP: v0.14.1 (a1a9a700e104e53ba908cf81b76a3d9f7132a43c)
- job status when this step ran: success
- gcc: g++ (Ubuntu 13.3.0-6ubuntu2~24.04.1) 13.3.0
- emscripten: emcc (Emscripten gcc/clang-like replacement + linker emulating GNU ld) 7.0.5 (8a4769663e53a3b44b1da03809cb079b45e032a4)
- node: v22.23.5
- reference: pyvrp 0.14.1
- smoke wasm bytes: 119913
- engine wasm bytes: 315459
- engine js glue bytes: 11151

## distinct compiler errors in wasm.log
```
```

## browser app

- examples vs original files: identical
- latency engine sources: llrp_fast.cpp: OK poolsp.hpp: OK 
- CCVRP data commit: 0a00d7c7355a8650e0363bec7ee774cb4571df58
```
OK   X-n101-k25 [open] seed=1 iters=1000 slices=28 cost=15428 routes=27
OK   X-n101-k25 [fleet] seed=1 iters=1000 slices=28 cost=2368416 routes=26
OK   X-n101-k25 [open] [fleet] seed=1 iters=1000 slices=28 cost=2356109 routes=26
OK   RC208 seed=1 iters=1000 slices=28 cost=7779 routes=4
OK   RC208 [open] seed=1 iters=1000 slices=28 cost=6327 routes=9
OK   RC208 [fleet] seed=1 iters=1000 slices=28 cost=206843 routes=3
OK   RC208 [open] [fleet] seed=1 iters=1000 slices=28 cost=206181 routes=3
OK   PR11A seed=1 iters=1000 slices=28 cost=73856 routes=34
OK   PR11A [open] seed=1 iters=1000 slices=28 cost=50123 routes=38
OK   PR11A [fleet] seed=1 iters=1000 slices=28 cost=27630934 routes=34
OK   PR11A [open] [fleet] seed=1 iters=1000 slices=28 cost=25989448 routes=32
OK   X101-FSMFD seed=1 iters=1000 slices=28 cost=3694996 routes=25
OK   X101-FSMFD [open] seed=1 iters=1000 slices=28 cost=2555879 routes=27
OK   X-n101-50-k13 seed=1 iters=1000 slices=28 cost=19117 routes=14
OK   X-n101-50-k13 [open] seed=1 iters=1000 slices=28 cost=12610 routes=18
OK   lc101 seed=1 iters=1000 slices=28 cost=828937 routes=10
OK   lc101 [open] seed=1 iters=1000 slices=28 cost=556185 routes=10
OK   lc101 [fleet] seed=1 iters=1000 slices=28 cost=62248567 routes=10
OK   lc101 [open] [fleet] seed=1 iters=1000 slices=28 cost=61975815 routes=10
OK   C1_10_1 seed=1 iters=1000 slices=28 cost=385264 routes=80
OK   C1_10_1 [open] seed=1 iters=1000 slices=28 cost=224555 routes=76
OK   C201R0.25 seed=1 iters=1000 slices=28 cost=15392 routes=8
OK   PR01-SD seed=1 iters=1000 slices=28 cost=1655420 routes=7
OK   PR01-SD [open] seed=1 iters=1000 slices=28 cost=1300240 routes=8
OK   M-n101-k10-C34-V4 seed=1 iters=1000 slices=28 cost=458 routes=4
OK   M-n101-k10-C34-V4 [open] seed=1 iters=1000 slices=28 cost=312 routes=4
OK   X-n101-k25-SPD seed=1 iters=1000 slices=28 cost=29704 routes=29
OK   X-n101-k25-SPD [open] seed=1 iters=1000 slices=28 cost=16134 routes=30
OK   X-n101-k25-SPD [fleet] seed=1 iters=1000 slices=28 cost=2549919 routes=28
OK   X-n101-k25-SPD [open] [fleet] seed=1 iters=1000 slices=28 cost=2536852 routes=28
```
latency problem:
```
  CMT1: published solution re-evaluated 2230.3488 (BKS 2230.35)
  CMT3: published solution re-evaluated 4045.4198 (BKS 4045.42)
  CMT4: published solution re-evaluated 4987.5180 (BKS 4987.52)
  native: CMT1 2230.3488 in 400 iterations; CMT3 20 iterations valid; small table 60
  wasm: CMT1 2230.3488 in 400 iterations; CMT3 20 iterations valid; small table 60
  WebAssembly and native build return the same routes
latency.test: 49 checks OK (engines: native, wasm)
engine flags equal in model.js and latency_tools.py
OK   CMT1: 5 routes (K = 5), objective 2230.3488, engine 2230.3488, best known 2230.35, gap -0.0001 % 
OK   CMT2: 10 routes (K = 10), objective 2391.6294, engine 2391.6294, best known 2391.63, gap -0.0000 % 
OK   CMT3: 8 routes (K = 8), objective 4045.4198, engine 4045.4198, best known 4045.42, gap -0.0000 % 
OK   CMT4: 12 routes (K = 12), objective 4992.6434, engine 4992.6434, best known 4987.52, gap +0.1027 % 
```
```
OK   usage counter: only path/event, title, referrer (page views) are sent; nothing on localhost, file:, DNT or GPC
OK   backhaul rule (VRPB): matrices, open routes, tables, example, fewer-vehicles-first blocked
OK   pickup and delivery requests (PDPTW): matrices, labels, engine arrays, fleet cost, route load
OK   maximum number of vehicles: engine arrays, never above the instance, combined with fewer vehicles first, lower bound from the load
OK   optional customers with prizes: tables, engine arrays, unvisited customers, fleet rules, exact model refused
OK   release times and several trips per vehicle: tables, engine arrays, trips in a route, exact model refused
OK   site-dependent vehicles: profile matrices, engine arrays, route distance per profile, open routes, exact model refused
OK   customer groups (GVRP): tables, engine arrays, groups served, fleet rules, exact model refused
OK   service worker: 50 files precached, cache vrp-variants-4f6016133445
OK   CMT4-latency [fleet]: option not offered for fixed vehicle costs (box disabled, note shown)
OK   X-n101-k25 [open+fleet]: objective 15,875, 26 routes (equals native)
OK   RC208 [open+fleet]: objective 789.6, 3 routes (equals native)
OK   PR11A [open+fleet]: objective 5,456.8, 32 routes (equals native)
OK   X101-FSMFD [open+fleet]: option not offered for fixed vehicle costs (box disabled, note shown)
OK   lc101 [open+fleet]: objective 556.19, 10 routes (equals native)
OK   X-n101-50-k13 [open+fleet]: option not offered for fixed vehicle costs (box disabled, note shown)
OK   X-n101-k25-SPD [open+fleet]: objective 16,600, 28 routes (equals native)
OK   C1_10_1 [open+fleet]: option not offered for fixed vehicle costs (box disabled, note shown)
OK   C201R0.25 [open+fleet]: option not offered for fixed vehicle costs (box disabled, note shown)
OK   PR01-SD [open+fleet]: option not offered for fixed vehicle costs (box disabled, note shown)
OK   M-n101-k10-C34-V4 [open+fleet]: option not offered for fixed vehicle costs (box disabled, note shown)
OK   CMT1-latency [open+fleet]: option not offered for fixed vehicle costs (box disabled, note shown)
OK   CMT3-latency [open+fleet]: option not offered for fixed vehicle costs (box disabled, note shown)
OK   CMT4-latency [open+fleet]: option not offered for fixed vehicle costs (box disabled, note shown)
OK   latency-example: CMT1 total latency 2,230.35 (proved optimum 2,230.35), 5 routes, latency column adds up, file and Stop checked
OK   latency-table: fleet size required, total latency 60.00 in 2 routes, a fleet that cannot carry the load is reported
OK   csv-table: 12 customers served in 5 routes, capacities respected
OK   max-vehicles: 2 vehicles reported as impossible, 5 vehicles used 5 routes, note and instance info follow the box
OK   oversized demand is rejected with a message
OK   csv-spd: 9 customers served in 4 routes, load on board within capacity
OK   csv-prize: 5 of 6 customers served, objective 133 = distance 132 + prize 1
OK   csv-reload: 4 customers served on one vehicle in 4 trips, load per trip within capacity
OK   csv-group: 3 of 6 customers visited (one per group, the nearest), objective 26 = distance 26
OK   stop button: Stopped after 0.10 s, 143 iterations. Best objective 28,692 with 27 routes. (0.09 s)
NOTE cancelled on purpose: http://127.0.0.1:43393/assets/engine/latency_engine.wasm net::ERR_ABORTED (fetch; 10 ms after the test last left a page or stopped a run; last step: "stop button: Stopped after 0.10 s, 143 iterations. Best objective 28,6")
OK   privacy page served and mentions GoatCounter
OK   Learn page reached from the Solver; sections and references present
OK   offline: 50 files cached; the page loaded and solved (27 routes, 300 iterations) with the network off; exact solution of C101-25 (191.3); Learn page served
all UI checks passed
```

## exact solution (HiGHS)
```
exact vs brute force: 64 random instances agree
LP file 2297 bytes, 24 variables, 33 rows
exact.test.mjs: all checks passed
VRPTW_seed_1.lp              native      85.1000  wasm      85.1000  ok
VRPTW_seed_10.lp             native     107.8000  wasm     107.8000  ok
VRPTW_seed_11.lp             native     136.0380  wasm     136.0380  ok
VRPTW_seed_13.lp             native      96.0000  wasm      96.0000  ok
VRPTW_seed_14.lp             native      87.5020  wasm      87.5020  ok
VRPTW_seed_17.lp             native      87.7520  wasm      87.7520  ok
VRPTW_seed_18.lp             native      70.0000  wasm      70.0000  ok
VRPTW_seed_19.lp             native     101.0000  wasm     101.0000  ok
VRPTW_seed_2.lp              native      88.9930  wasm      88.9930  ok
VRPTW_seed_20.lp             native      76.6590  wasm      76.6590  ok
VRPTW_seed_22.lp             native     131.8000  wasm     131.8000  ok
VRPTW_seed_23.lp             native      78.6580  wasm      78.6580  ok
VRPTW_seed_26.lp             native      96.3000  wasm      96.3000  ok
VRPTW_seed_28.lp             native      88.4000  wasm      88.4000  ok
VRPTW_seed_29.lp             native     106.1230  wasm     106.1230  ok
VRPTW_seed_3.lp              native      82.0000  wasm      82.0000  ok
VRPTW_seed_31.lp             native     138.7000  wasm     138.7000  ok
VRPTW_seed_32.lp             native      70.0200  wasm      70.0200  ok
VRPTW_seed_34.lp             native     142.8000  wasm     142.8000  ok
VRPTW_seed_38.lp             native     156.5030  wasm     156.5030  ok
VRPTW_seed_4.lp              native      52.6000  wasm      52.6000  ok
VRPTW_seed_5.lp              native     122.4710  wasm     122.4710  ok
VRPTW_seed_7.lp              native     168.3000  wasm     168.3000  ok
VRPTW_seed_8.lp              native      69.3660  wasm      69.3660  ok
24/24 models agree
app/examples/C101-25.json k=25: exact 1913  PyVRP 1913  routes 3
app/examples/R101-25.json k=25: exact 6171  PyVRP 6171  routes 8
app/examples/RC101-25.json k=25: exact 4611  PyVRP 4611  routes 4
app/examples/lc101-25.json k=25: exact 360239  PyVRP 360239  routes 5
OK   X-n101-k25 [not offered]: the card explains why the exact model is not available
OK   PR11A [not offered]: the card explains why the exact model is not available
OK   X101-FSMFD [not offered]: the card explains why the exact model is not available
OK   lc101 [not offered]: the card explains why the exact model is not available
OK   C101-25 [exact]: optimum 191.3 with 3 vehicles in the page, published 191.3; PyVRP found 191.3; the optimum is 191.3. PyVRP's solution is optimal.
OK   map toggle switches between the PyVRP and the exact routes
OK   C101-25 [model file]: 48656 bytes, file C101-25-model.lp
OK   R101-25 [exact]: optimum 617.1 with 8 vehicles in the page, published 617.1; PyVRP found 617.1; the optimum is 617.1. PyVRP's solution is optimal.
OK   RC101-25 [exact]: optimum 461.1 with 4 vehicles in the page, published 461.1; PyVRP found 461.1; the optimum is 461.1. PyVRP's solution is optimal.
OK   lc101-25 [exact]: optimum 360.24 in 5 routes (50 stops)
OK   RC208-10 [time limit]: Time limit: objective 137.5, lower bound 110.2, gap 19.85 %
OK   RC208-10 [stop]: Stopped. Best objective 137.5, lower bound 107.7. (0.01 s)
OK   a second run after Stop works (Time limit)
OK   csv table [exact]: Optimal, objective 217, 3 routes
OK   csv table [exact, at most 2 vehicles]: No solution exists
all exact-solution UI checks passed
```

## parallel runs
```
OK   progress: the best run, summed iterations, slowest time, routes only when the best solution changes
OK   a run without a feasible solution does not count; all without: cost null, best -1, no routes
OK   tie: the lower run (lower seed) wins
OK   done only after every run; the best feasible run's result; sums; stopped if any was stopped
OK   done without any feasible solution: the first run's result, cost null
OK   one run is the old behaviour: the messages pass through
OK   error passes through, ready is dropped
OK   seeds and the number of runs
8 pool tests passed
OK   the browser reports 4 threads; up to 4 parallel runs offered
OK   single runs, seeds 1: 28340, 2: 28248, 3: 28444, 4: 28314
OK   2 parallel runs: objective 28248 = best of seeds 1..2 (seed 2), 600 iterations in total
OK   4 parallel runs: objective 28248 = best of seeds 1..4 (seed 2), 1,200 iterations in total
OK   99 parallel runs are limited to 4
OK   stop with 2 runs: "Stopped after 0.81 s, 2,692 iterations in 2 parallel runs, best from the run with seed 1. …"
OK   single run after the parallel ones: objective 28340 as before
OK   latency problem: parallel runs not offered (input disabled, note hidden)
all parallel-run checks passed
```

## speed: native vs WASM (same seed and iterations; median of 3 runs, first run in brackets)
| instance | clients | iterations | native s, median (first) | Node WASM s | Node/native | Chrome WASM s | Chrome/native | same cost in all |
|---|---|---|---|---|---|---|---|---|
| PR11A | 360 | 3000 | 1.76 (1.77) | 3.41 (3.45) | 1.94x | 3.25 (3.40) | 1.85x | yes |
| X-n401-k29 | 400 | 2000 | 1.01 (1.01) | 1.99 (1.99) | 1.96x | 1.91 (1.91) | 1.88x | yes |
| R1_10_1 | 1000 | 1000 | 1.28 (1.27) | 2.27 (2.27) | 1.78x | 2.24 (2.24) | 1.76x | yes |
| X-n1001-k43 | 1000 | 1000 | 1.06 (1.06) | 1.95 (1.93) | 1.84x | 1.85 (1.87) | 1.75x | yes |

Node: node v22.23.5

Chrome: Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/158.0.0.0 Safari/537.36

## native.log (last 40 lines)
```
compile: 12s (35 translation units)
link: 5s
```

## wasm.log (last 40 lines)
```
compile: 8s (35 translation units)
link: 6s
```

## smoke-test.log (last 40 lines)
```
native: {"distance":54,"numRoutes":2,"feasible":1,"neighbourCount":15,"rngFirstSeed1":-1908319193,"rngFirstSeed42":-1908319220}
wasm  : {"distance":54,"numRoutes":2,"feasible":1,"neighbourCount":15,"rngFirstSeed1":-1908319193,"rngFirstSeed42":-1908319220}
PASS: WASM matches native and hand-computed values
```

## parity-native.log (last 40 lines)
```
OK   OkSmallPrizes.txt seed=1 iters=1000 cost=3305 py=0.02s native=0.01s
OK   OkSmallPrizes.txt seed=2 iters=1000 cost=3305 py=0.02s native=0.01s
OK   C1_10_1.vrp [open] seed=1 iters=1000 cost=224555 py=0.53s native=0.54s
OK   C1_10_1.vrp [open] seed=2 iters=1000 cost=231147 py=0.53s native=0.54s
OK   C201R0.25.vrp seed=1 iters=1000 cost=15392 py=0.94s native=0.88s
OK   C201R0.25.vrp seed=2 iters=1000 cost=15611 py=0.92s native=0.88s
OK   RC208R0.5.vrp seed=1 iters=1000 cost=17166 py=1.12s native=1.08s
OK   RC208R0.5.vrp seed=2 iters=1000 cost=17137 py=1.10s native=1.06s
OK   R211R0.75.vrp seed=1 iters=1000 cost=12868 py=1.04s native=1.00s
OK   R211R0.75.vrp seed=2 iters=1000 cost=12822 py=1.01s native=0.98s
OK   OkSmallMultipleReloadDepots.txt seed=1 iters=1000 cost=7066 py=0.02s native=0.01s
OK   OkSmallMultipleReloadDepots.txt seed=2 iters=1000 cost=7066 py=0.02s native=0.01s
OK   OkSmallMultipleTrips.txt seed=1 iters=1000 cost=9155 py=0.02s native=0.01s
OK   OkSmallMultipleTrips.txt seed=2 iters=1000 cost=9155 py=0.02s native=0.01s
OK   OkSmallReleaseTimes.txt seed=1 iters=1000 cost=10764 py=0.02s native=0.01s
OK   OkSmallReleaseTimes.txt seed=2 iters=1000 cost=10764 py=0.02s native=0.01s
OK   PR01.vrp seed=1 iters=1000 cost=1655420 py=0.38s native=0.34s
OK   PR01.vrp seed=2 iters=1000 cost=1655420 py=0.38s native=0.36s
OK   PR02.vrp seed=1 iters=1000 cost=2958633 py=0.51s native=0.49s
OK   PR02.vrp seed=2 iters=1000 cost=2945223 py=0.55s native=0.52s
OK   PR05.vrp seed=1 iters=1000 cost=6194206 py=0.94s native=0.90s
OK   PR05.vrp seed=2 iters=1000 cost=6170757 py=1.10s native=1.05s
OK   PR12.vrp seed=1 iters=1000 cost=2566555 py=0.44s native=0.42s
OK   PR12.vrp seed=2 iters=1000 cost=2547337 py=0.45s native=0.42s
OK   PR01.vrp [open] seed=1 iters=1000 cost=1300240 py=0.39s native=0.36s
OK   PR01.vrp [open] seed=2 iters=1000 cost=1301549 py=0.40s native=0.37s
OK   PR05.vrp [open] seed=1 iters=1000 cost=4957530 py=0.93s native=0.89s
OK   PR05.vrp [open] seed=2 iters=1000 cost=4954186 py=0.93s native=0.89s
OK   M-n101-k10-C34-V4.vrp seed=1 iters=1000 cost=458 py=0.18s native=0.16s
OK   M-n101-k10-C34-V4.vrp seed=2 iters=1000 cost=458 py=0.18s native=0.17s
OK   M-n151-k12-C76-V6.vrp seed=1 iters=1000 cost=660 py=0.37s native=0.35s
OK   M-n151-k12-C76-V6.vrp seed=2 iters=1000 cost=662 py=0.36s native=0.34s
OK   G-n262-k25-C88-V9.vrp seed=1 iters=1000 cost=2528 py=0.34s native=0.32s
OK   G-n262-k25-C88-V9.vrp seed=2 iters=1000 cost=2530 py=0.33s native=0.31s
OK   L-560-C113-R5.vrp seed=1 iters=1000 cost=8681079 py=0.21s native=0.21s
OK   L-560-C113-R5.vrp seed=2 iters=1000 cost=8545599 py=0.21s native=0.21s
OK   M-n101-k10-C34-V4.vrp [open] seed=1 iters=1000 cost=312 py=0.18s native=0.15s
OK   M-n101-k10-C34-V4.vrp [open] seed=2 iters=1000 cost=314 py=0.17s native=0.16s
OK   M-n200-k16-C100-V8.vrp [open] seed=1 iters=1000 cost=678 py=0.53s native=0.50s
OK   M-n200-k16-C100-V8.vrp [open] seed=2 iters=1000 cost=663 py=0.52s native=0.49s
```

## parity-wasm.log (last 40 lines)
```
OK   RC208.vrp.txt seed=1 iters=1000 cost=7779 routes=4
OK   RC208.vrp.txt seed=2 iters=1000 cost=7965 routes=4
OK   X115-HVRP.vrp.txt seed=1 iters=1000 cost=20078182 routes=14
OK   X115-HVRP.vrp.txt seed=2 iters=1000 cost=9223372036854776000 routes=15
OK   PR11A.vrp.txt seed=1 iters=1000 cost=73856 routes=34
OK   PR11A.vrp.txt seed=2 iters=1000 cost=74430 routes=35
OK   X-n101-50-k13.vrp.txt seed=1 iters=1000 cost=191348 routes=14
OK   X-n101-50-k13.vrp.txt seed=2 iters=1000 cost=191850 routes=14
OK   SmallVRPSPD.vrp.txt seed=1 iters=1000 cost=824 routes=1
OK   SmallVRPSPD.vrp.txt seed=2 iters=1000 cost=824 routes=1
OK   OkSmallPrizes.txt.txt seed=1 iters=1000 cost=33050 routes=1
OK   OkSmallPrizes.txt.txt seed=2 iters=1000 cost=33050 routes=1
OK   C1_10_1.vrp.txt seed=1 iters=1000 cost=385264 routes=80
OK   C1_10_1.vrp.txt seed=2 iters=1000 cost=377915 routes=79
OK   OkSmallMultipleReloadDepots.txt.txt seed=1 iters=1000 cost=70660 routes=1
OK   OkSmallMultipleReloadDepots.txt.txt seed=2 iters=1000 cost=70660 routes=1
OK   C201R0.25.vrp.txt seed=1 iters=1000 cost=15392 routes=8
OK   C201R0.25.vrp.txt seed=2 iters=1000 cost=15611 routes=7
OK   PR01.vrp.txt seed=1 iters=1000 cost=16533 routes=7
OK   PR01.vrp.txt seed=2 iters=1000 cost=16533 routes=7
OK   PR02.vrp.txt seed=1 iters=1000 cost=29756 routes=12
OK   PR02.vrp.txt seed=2 iters=1000 cost=29636 routes=12
OK   M-n101-k10-C34-V4.vrp.txt seed=1 iters=1000 cost=4551 routes=4
OK   M-n101-k10-C34-V4.vrp.txt seed=2 iters=1000 cost=4551 routes=4
OK   G-n262-k25-C88-V9.vrp.txt seed=1 iters=1000 cost=25326 routes=9
OK   G-n262-k25-C88-V9.vrp.txt seed=2 iters=1000 cost=25149 routes=9
```

## bench-node.log (last 40 lines)
```
PR11A 3.45s 3.41s 3.41s
X-n401-k29 1.99s 1.98s 1.99s
R1_10_1 2.27s 2.27s 2.31s
X-n1001-k43 1.93s 1.96s 1.95s
```

## bench-chrome.log (last 40 lines)
```
[http 404] http://127.0.0.1:34577/favicon.ico
[page] Failed to load resource: the server responded with a status of 404 (Not Found)
Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/158.0.0.0 Safari/537.36
PR11A 3.40s 3.25s 3.24s
X-n401-k29 1.91s 1.90s 1.91s
R1_10_1 2.24s 2.25s 2.23s
X-n1001-k43 1.87s 1.84s 1.85s
```
