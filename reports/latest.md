# wasm-build run 21

- repository commit: ae6455e507bfe1ad6de2e3015cd724967dc62ad1
- PyVRP: v0.14.1 (a1a9a700e104e53ba908cf81b76a3d9f7132a43c)
- job status when this step ran: success
- gcc: g++ (Ubuntu 13.3.0-6ubuntu2~24.04.1) 13.3.0
- emscripten: emcc (Emscripten gcc/clang-like replacement + linker emulating GNU ld) 7.0.5 (8a4769663e53a3b44b1da03809cb079b45e032a4)
- node: v22.23.5
- reference: pyvrp 0.14.1
- smoke wasm bytes: 119913
- engine wasm bytes: 301187
- engine js glue bytes: 11151

## distinct compiler errors in wasm.log
```
```

## browser app

- examples vs original files: identical
```
OK   X-n101-k25 seed=1 iters=1000 slices=28 cost=28083 routes=27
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
OK   X-n101-k25-SPD seed=1 iters=1000 slices=28 cost=29704 routes=29
OK   X-n101-k25-SPD [open] seed=1 iters=1000 slices=28 cost=16134 routes=30
OK   X-n101-k25-SPD [fleet] seed=1 iters=1000 slices=28 cost=2549919 routes=28
OK   X-n101-k25-SPD [open] [fleet] seed=1 iters=1000 slices=28 cost=2536852 routes=28
```
```
OK   usage counter: only path/event, title, referrer (page views) are sent; nothing on localhost, file:, DNT or GPC
OK   backhaul rule (VRPB): matrices, open routes, tables, example, fewer-vehicles-first blocked
OK   pickup and delivery requests (PDPTW): matrices, labels, engine arrays, fleet cost, route load
OK   maximum number of vehicles: engine arrays, never above the instance, combined with fewer vehicles first, lower bound from the load
OK   optional customers with prizes: tables, engine arrays, unvisited customers, fleet rules, exact model refused
OK   service worker: 39 files precached, cache vrp-variants-9610bf32d2aa
OK   lc101 [open]: objective 556.19, 10 routes (equals native, no return leg drawn)
OK   X-n101-50-k13 [open]: objective 12,610, 18 routes (equals native, no return leg drawn)
OK   X-n101-k25-SPD [open]: objective 16,134, 30 routes (equals native, no return leg drawn)
OK   C1_10_1 [open]: objective 22,455.5, 76 routes (equals native, no return leg drawn)
OK   X-n101-k25 [fleet]: objective 28,182, 26 routes (equals native)
OK   RC208 [fleet]: objective 855.8, 3 routes (equals native)
OK   PR11A [fleet]: objective 7,512.4, 34 routes (equals native)
OK   X101-FSMFD [fleet]: option not offered for fixed vehicle costs (box disabled, note shown)
OK   lc101 [fleet]: objective 828.94, 10 routes (equals native)
OK   X-n101-50-k13 [fleet]: option not offered for fixed vehicle costs (box disabled, note shown)
OK   X-n101-k25-SPD [fleet]: objective 29,667, 28 routes (equals native)
OK   C1_10_1 [fleet]: option not offered for fixed vehicle costs (box disabled, note shown)
OK   X-n101-k25 [open+fleet]: objective 15,875, 26 routes (equals native)
OK   RC208 [open+fleet]: objective 789.6, 3 routes (equals native)
OK   PR11A [open+fleet]: objective 5,456.8, 32 routes (equals native)
OK   X101-FSMFD [open+fleet]: option not offered for fixed vehicle costs (box disabled, note shown)
OK   lc101 [open+fleet]: objective 556.19, 10 routes (equals native)
OK   X-n101-50-k13 [open+fleet]: option not offered for fixed vehicle costs (box disabled, note shown)
OK   X-n101-k25-SPD [open+fleet]: objective 16,600, 28 routes (equals native)
OK   C1_10_1 [open+fleet]: option not offered for fixed vehicle costs (box disabled, note shown)
OK   csv-table: 12 customers served in 5 routes, capacities respected
OK   max-vehicles: 2 vehicles reported as impossible, 5 vehicles used 5 routes, note and instance info follow the box
OK   oversized demand is rejected with a message
OK   csv-spd: 9 customers served in 4 routes, load on board within capacity
OK   csv-prize: 5 of 6 customers served, objective 133 = distance 132 + prize 1
OK   stop button: Stopped after 0.10 s, 125 iterations. Best objective 28,692 with 27 routes. (0.08 s)
OK   privacy page served and mentions GoatCounter
OK   Learn page reached from the Solver; sections and references present
OK   offline: 39 files cached; the page loaded and solved (27 routes, 300 iterations) with the network off; exact solution of C101-25 (191.3); Learn page served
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
OK   RC208-10 [time limit]: Time limit: objective 137.5, lower bound 109.9, gap 20.07 %
OK   RC208-10 [stop]: Stopped. Best objective 137.5, lower bound 107.7. (0.01 s)
OK   a second run after Stop works (Time limit)
OK   csv table [exact]: Optimal, objective 217, 3 routes
OK   csv table [exact, at most 2 vehicles]: No solution exists
all exact-solution UI checks passed
```

## speed: native vs WASM (same seed and iterations; median of 3 runs, first run in brackets)
| instance | clients | iterations | native s, median (first) | Node WASM s | Node/native | Chrome WASM s | Chrome/native | same cost in all |
|---|---|---|---|---|---|---|---|---|
| PR11A | 360 | 3000 | 2.43 (2.39) | 4.27 (4.27) | 1.76x | 4.22 (4.39) | 1.74x | yes |
| X-n401-k29 | 400 | 2000 | 1.37 (1.37) | 2.40 (2.42) | 1.76x | 2.39 (2.39) | 1.75x | yes |
| R1_10_1 | 1000 | 1000 | 2.10 (2.13) | 3.08 (3.08) | 1.46x | 2.89 (3.04) | 1.37x | yes |
| X-n1001-k43 | 1000 | 1000 | 1.47 (1.47) | 2.61 (2.49) | 1.78x | 2.47 (2.47) | 1.69x | yes |

Node: node v22.23.5

Chrome: Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/158.0.0.0 Safari/537.36

## native.log (last 40 lines)
```
compile: 15s (35 translation units)
link: 6s
```

## wasm.log (last 40 lines)
```
compile: 9s (35 translation units)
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
OK   SmallVRPSPD.vrp seed=1 iters=1000 cost=824 py=0.02s native=0.01s
OK   SmallVRPSPD.vrp seed=2 iters=1000 cost=824 py=0.01s native=0.01s
OK   RC208.vrp [open] seed=1 iters=1000 cost=6327 py=0.42s native=0.38s
OK   RC208.vrp [open] seed=2 iters=1000 cost=6348 py=0.40s native=0.38s
OK   X115-HVRP.vrp [open] seed=1 iters=1000 cost=14680336 py=0.64s native=0.60s
OK   X115-HVRP.vrp [open] seed=2 iters=1000 cost=14670919 py=0.60s native=0.57s
OK   PR11A.vrp [open] seed=1 iters=1000 cost=50123 py=0.80s native=0.74s
OK   PR11A.vrp [open] seed=2 iters=1000 cost=50133 py=0.85s native=0.80s
OK   X-n101-50-k13.vrp [open] seed=1 iters=1000 cost=125452 py=0.58s native=0.56s
OK   X-n101-50-k13.vrp [open] seed=2 iters=1000 cost=126431 py=0.57s native=0.54s
OK   RC208.vrp [fleet] seed=1 iters=1000 cost=206843 py=0.54s native=0.51s
OK   RC208.vrp [fleet] seed=2 iters=1000 cost=206918 py=0.49s native=0.47s
OK   PR11A.vrp [fleet] seed=1 iters=1000 cost=27630934 py=1.08s native=0.96s
OK   PR11A.vrp [fleet] seed=2 iters=1000 cost=26011264 py=0.93s native=0.92s
OK   X-n101-k25.vrp [fleet] seed=1 iters=1000 cost=2368416 py=0.48s native=0.41s
OK   X-n101-k25.vrp [fleet] seed=2 iters=1000 cost=2368502 py=0.44s native=0.40s
OK   RC208.vrp [open] [fleet] seed=1 iters=1000 cost=206181 py=0.51s native=0.48s
OK   RC208.vrp [open] [fleet] seed=2 iters=1000 cost=206395 py=0.47s native=0.46s
OK   PR11A.vrp [open] [fleet] seed=1 iters=1000 cost=25989448 py=0.88s native=0.79s
OK   PR11A.vrp [open] [fleet] seed=2 iters=1000 cost=25988024 py=0.89s native=0.79s
OK   X-n101-k25.vrp [open] [fleet] seed=1 iters=1000 cost=2356109 py=0.47s native=0.42s
OK   X-n101-k25.vrp [open] [fleet] seed=2 iters=1000 cost=2355915 py=0.44s native=0.42s
OK   X-n101-k25.vrp [spd] seed=1 iters=1000 cost=29704 py=0.45s native=0.41s
OK   X-n101-k25.vrp [spd] seed=2 iters=1000 cost=29563 py=0.44s native=0.42s
OK   RC208.vrp [spd] seed=1 iters=1000 cost=7779 py=0.49s native=0.46s
OK   RC208.vrp [spd] seed=2 iters=1000 cost=7965 py=0.46s native=0.44s
OK   X-n101-k25.vrp [open] [spd] seed=1 iters=1000 cost=16134 py=0.44s native=0.39s
OK   X-n101-k25.vrp [open] [spd] seed=2 iters=1000 cost=15947 py=0.42s native=0.39s
OK   RC208.vrp [open] [spd] seed=1 iters=1000 cost=6327 py=0.41s native=0.38s
OK   RC208.vrp [open] [spd] seed=2 iters=1000 cost=6348 py=0.39s native=0.38s
OK   C1_10_1.vrp seed=1 iters=1000 cost=385264 py=0.77s native=0.78s
OK   C1_10_1.vrp seed=2 iters=1000 cost=377915 py=0.84s native=0.96s
OK   R2_10_5.vrp seed=1 iters=1000 cost=259072 py=0.81s native=0.86s
OK   R2_10_5.vrp seed=2 iters=1000 cost=252084 py=0.82s native=0.87s
OK   RC1_10_3.vrp seed=1 iters=1000 cost=329189 py=1.26s native=1.25s
OK   RC1_10_3.vrp seed=2 iters=1000 cost=345604 py=1.17s native=1.17s
OK   OkSmallPrizes.txt seed=1 iters=1000 cost=3305 py=0.02s native=0.01s
OK   OkSmallPrizes.txt seed=2 iters=1000 cost=3305 py=0.02s native=0.01s
OK   C1_10_1.vrp [open] seed=1 iters=1000 cost=224555 py=0.75s native=0.75s
OK   C1_10_1.vrp [open] seed=2 iters=1000 cost=231147 py=0.72s native=0.72s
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
```

## bench-node.log (last 40 lines)
```
PR11A 4.27s 4.23s 4.31s
X-n401-k29 2.42s 2.40s 2.40s
R1_10_1 3.08s 3.00s 3.08s
X-n1001-k43 2.49s 2.68s 2.61s
```

## bench-chrome.log (last 40 lines)
```
[http 404] http://127.0.0.1:33705/favicon.ico
[page] Failed to load resource: the server responded with a status of 404 (Not Found)
Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/158.0.0.0 Safari/537.36
PR11A 4.39s 4.21s 4.22s
X-n401-k29 2.39s 2.39s 2.40s
R1_10_1 3.04s 2.89s 2.78s
X-n1001-k43 2.47s 2.53s 2.35s
```
