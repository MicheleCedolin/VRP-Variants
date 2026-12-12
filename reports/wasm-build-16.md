# wasm-build run 16

- repository commit: bfb8af9027f500f0cdc767d8a3718701197c0a43
- PyVRP: v0.14.1 (a1a9a700e104e53ba908cf81b76a3d9f7132a43c)
- job status when this step ran: failure
- gcc: g++ (Ubuntu 13.3.0-6ubuntu2~24.04.1) 13.3.0
- emscripten: emcc (Emscripten gcc/clang-like replacement + linker emulating GNU ld) 7.0.5 (8a4769663e53a3b44b1da03809cb079b45e032a4)
- node: v22.23.5
- reference: pyvrp 0.14.1
- smoke wasm bytes: 119913
- engine wasm bytes: 300458
- engine js glue bytes: 11102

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
```
```
OK   usage counter: only path/event, title, referrer (page views) are sent; nothing on localhost, file:, DNT or GPC
OK   backhaul rule (VRPB): matrices, open routes, tables, example, fewer-vehicles-first blocked
OK   pickup and delivery requests (PDPTW): matrices, labels, engine arrays, fleet cost, route load
OK   service worker: 27 files precached, cache vrp-variants-3a3661f55c1d
OK   PR11A: objective 7,385.6, 34 routes, 1,000 iterations in 1.9 s (equals native)
OK   X101-FSMFD: objective 3,694,996, 25 routes, 1,000 iterations in 1.0 s (equals native)
OK   lc101: objective 828.94, 10 routes, 1,000 iterations in 1.2 s (equals native)
OK   X-n101-50-k13: objective 19,117, 14 routes, 1,000 iterations in 1.6 s (equals native)
OK   X-n101-k25 [open]: objective 15,428, 27 routes (equals native, no return leg drawn)
OK   RC208 [open]: objective 632.7, 9 routes (equals native, no return leg drawn)
OK   PR11A [open]: objective 5,012.3, 38 routes (equals native, no return leg drawn)
OK   X101-FSMFD [open]: objective 2,555,879, 27 routes (equals native, no return leg drawn)
OK   lc101 [open]: objective 556.19, 10 routes (equals native, no return leg drawn)
OK   X-n101-50-k13 [open]: objective 12,610, 18 routes (equals native, no return leg drawn)
OK   X-n101-k25 [fleet]: objective 28,182, 26 routes (equals native)
OK   RC208 [fleet]: objective 855.8, 3 routes (equals native)
OK   PR11A [fleet]: objective 7,512.4, 34 routes (equals native)
OK   X101-FSMFD [fleet]: option not offered for fixed vehicle costs (box disabled, note shown)
OK   lc101 [fleet]: objective 828.94, 10 routes (equals native)
OK   X-n101-50-k13 [fleet]: option not offered for fixed vehicle costs (box disabled, note shown)
OK   X-n101-k25 [open+fleet]: objective 15,875, 26 routes (equals native)
OK   RC208 [open+fleet]: objective 789.6, 3 routes (equals native)
OK   PR11A [open+fleet]: objective 5,456.8, 32 routes (equals native)
OK   X101-FSMFD [open+fleet]: option not offered for fixed vehicle costs (box disabled, note shown)
OK   lc101 [open+fleet]: objective 556.19, 10 routes (equals native)
OK   X-n101-50-k13 [open+fleet]: option not offered for fixed vehicle costs (box disabled, note shown)
OK   csv-table: 12 customers served in 5 routes, capacities respected
OK   oversized demand is rejected with a message
OK   stop button: Stopped after 0.10 s, 97 iterations. Best objective 28,935 with 26 routes. (0.10 s)
OK   privacy page served and mentions GoatCounter
OK   Learn page reached from the Solver; sections and references present
FAIL request failed: http://127.0.0.1:35091/assets/engine/vrp_engine.wasm net::ERR_ABORTED
OK   offline: 27 files cached; the page loaded and solved (27 routes, 300 iterations) with the network off; Learn page served
1 problem(s)
```

## speed: native vs WASM (same seed and iterations; median of 3 runs, first run in brackets)
(missing)

## native.log (last 40 lines)
```
compile: 19s (35 translation units)
link: 7s
```

## wasm.log (last 40 lines)
```
compile: 13s (35 translation units)
link: 8s
```

## smoke-test.log (last 40 lines)
```
native: {"distance":54,"numRoutes":2,"feasible":1,"neighbourCount":15,"rngFirstSeed1":-1908319193,"rngFirstSeed42":-1908319220}
wasm  : {"distance":54,"numRoutes":2,"feasible":1,"neighbourCount":15,"rngFirstSeed1":-1908319193,"rngFirstSeed42":-1908319220}
PASS: WASM matches native and hand-computed values
```

## parity-native.log (last 40 lines)
```
OK   RC208.vrp seed=1 iters=1000 cost=7779 py=0.61s native=0.56s
OK   RC208.vrp seed=2 iters=1000 cost=7965 py=0.58s native=0.54s
OK   X115-HVRP.vrp seed=1 iters=1000 cost=20078182 py=0.82s native=0.77s
OK   X115-HVRP.vrp seed=2 iters=1000 cost=None py=0.74s native=0.68s
OK   PR11A.vrp seed=1 iters=1000 cost=73856 py=1.11s native=1.05s
OK   PR11A.vrp seed=2 iters=1000 cost=74430 py=1.08s native=1.03s
OK   X-n101-50-k13.vrp seed=1 iters=1000 cost=191348 py=0.92s native=0.85s
OK   X-n101-50-k13.vrp seed=2 iters=1000 cost=191850 py=0.88s native=0.81s
OK   SmallVRPSPD.vrp seed=1 iters=1000 cost=824 py=0.02s native=0.01s
OK   SmallVRPSPD.vrp seed=2 iters=1000 cost=824 py=0.02s native=0.01s
OK   RC208.vrp [open] seed=1 iters=1000 cost=6327 py=0.51s native=0.46s
OK   RC208.vrp [open] seed=2 iters=1000 cost=6348 py=0.49s native=0.46s
OK   X115-HVRP.vrp [open] seed=1 iters=1000 cost=14680336 py=0.79s native=0.74s
OK   X115-HVRP.vrp [open] seed=2 iters=1000 cost=14670919 py=0.75s native=0.69s
OK   PR11A.vrp [open] seed=1 iters=1000 cost=50123 py=0.89s native=0.84s
OK   PR11A.vrp [open] seed=2 iters=1000 cost=50133 py=0.96s native=0.92s
OK   X-n101-50-k13.vrp [open] seed=1 iters=1000 cost=125452 py=0.73s native=0.68s
OK   X-n101-50-k13.vrp [open] seed=2 iters=1000 cost=126431 py=0.71s native=0.66s
OK   RC208.vrp [fleet] seed=1 iters=1000 cost=206843 py=0.67s native=0.62s
OK   RC208.vrp [fleet] seed=2 iters=1000 cost=206918 py=0.61s native=0.59s
OK   PR11A.vrp [fleet] seed=1 iters=1000 cost=27630934 py=1.20s native=1.13s
OK   PR11A.vrp [fleet] seed=2 iters=1000 cost=26011264 py=1.11s native=1.06s
OK   X-n101-k25.vrp [fleet] seed=1 iters=1000 cost=2368416 py=0.57s native=0.51s
OK   X-n101-k25.vrp [fleet] seed=2 iters=1000 cost=2368502 py=0.53s native=0.49s
OK   RC208.vrp [open] [fleet] seed=1 iters=1000 cost=206181 py=0.63s native=0.58s
OK   RC208.vrp [open] [fleet] seed=2 iters=1000 cost=206395 py=0.59s native=0.55s
OK   PR11A.vrp [open] [fleet] seed=1 iters=1000 cost=25989448 py=0.93s native=0.89s
OK   PR11A.vrp [open] [fleet] seed=2 iters=1000 cost=25988024 py=0.95s native=0.90s
OK   X-n101-k25.vrp [open] [fleet] seed=1 iters=1000 cost=2356109 py=0.57s native=0.52s
OK   X-n101-k25.vrp [open] [fleet] seed=2 iters=1000 cost=2355915 py=0.55s native=0.50s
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
```

## bench-node.log (last 40 lines)
```
(missing)
```

## bench-chrome.log (last 40 lines)
```
(missing)
```
