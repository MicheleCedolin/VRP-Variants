# wasm-build run 22

- repository commit: 1f06eb35c3e9fd821b07a0e2a7dace580fddaffe
- PyVRP: v0.14.1 (a1a9a700e104e53ba908cf81b76a3d9f7132a43c)
- job status when this step ran: failure
- gcc: g++ (Ubuntu 13.3.0-6ubuntu2~24.04.1) 13.3.0
- emscripten: emcc (Emscripten gcc/clang-like replacement + linker emulating GNU ld) 7.0.5 (8a4769663e53a3b44b1da03809cb079b45e032a4)
- node: v22.23.5
- reference: pyvrp 0.14.1
- smoke wasm bytes: 119913
- engine wasm bytes: 302184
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
OK   C201R0.25 seed=1 iters=1000 slices=28 cost=15392 routes=8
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
OK   release times and several trips per vehicle: tables, engine arrays, trips in a route, exact model refused
OK   service worker: 40 files precached, cache vrp-variants-038818dd58c6
OK   page loaded, engine ready, first example selected
OK   X-n101-k25: objective 28,083, 27 routes, 1,000 iterations in 1.0 s (equals native)
OK   RC208: objective 777.9, 4 routes, 1,000 iterations in 1.1 s (equals native)
OK   PR11A: objective 7,385.6, 34 routes, 1,000 iterations in 1.9 s (equals native)
OK   X101-FSMFD: objective 3,694,996, 25 routes, 1,000 iterations in 1.2 s (equals native)
OK   lc101: objective 828.94, 10 routes, 1,000 iterations in 1.2 s (equals native)
OK   X-n101-50-k13: objective 19,117, 14 routes, 1,000 iterations in 1.7 s (equals native)
OK   X-n101-k25-SPD: objective 29,704, 29 routes, 1,000 iterations in 1.0 s (equals native)
OK   C1_10_1: objective 38,526.4, 80 routes, 1,000 iterations in 1.6 s (equals native)
OK   C201R0.25: objective 1,539.2, 8 routes, 1,000 iterations in 2.4 s (equals native)
FAIL test aborted: Waiting failed: 5000ms exceeded
1 problem(s)
```

## exact solution (HiGHS)
```
(missing)
(missing)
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
compile: 15s (35 translation units)
link: 7s
```

## smoke-test.log (last 40 lines)
```
native: {"distance":54,"numRoutes":2,"feasible":1,"neighbourCount":15,"rngFirstSeed1":-1908319193,"rngFirstSeed42":-1908319220}
wasm  : {"distance":54,"numRoutes":2,"feasible":1,"neighbourCount":15,"rngFirstSeed1":-1908319193,"rngFirstSeed42":-1908319220}
PASS: WASM matches native and hand-computed values
```

## parity-native.log (last 40 lines)
```
OK   PR11A.vrp [fleet] seed=1 iters=1000 cost=27630934 py=1.19s native=1.14s
OK   PR11A.vrp [fleet] seed=2 iters=1000 cost=26011264 py=1.12s native=1.06s
OK   X-n101-k25.vrp [fleet] seed=1 iters=1000 cost=2368416 py=0.57s native=0.51s
OK   X-n101-k25.vrp [fleet] seed=2 iters=1000 cost=2368502 py=0.54s native=0.52s
OK   RC208.vrp [open] [fleet] seed=1 iters=1000 cost=206181 py=0.63s native=0.58s
OK   RC208.vrp [open] [fleet] seed=2 iters=1000 cost=206395 py=0.59s native=0.56s
OK   PR11A.vrp [open] [fleet] seed=1 iters=1000 cost=25989448 py=0.94s native=1.00s
OK   PR11A.vrp [open] [fleet] seed=2 iters=1000 cost=25988024 py=0.95s native=0.91s
OK   X-n101-k25.vrp [open] [fleet] seed=1 iters=1000 cost=2356109 py=0.58s native=0.51s
OK   X-n101-k25.vrp [open] [fleet] seed=2 iters=1000 cost=2355915 py=0.56s native=0.52s
OK   X-n101-k25.vrp [spd] seed=1 iters=1000 cost=29704 py=0.55s native=0.51s
OK   X-n101-k25.vrp [spd] seed=2 iters=1000 cost=29563 py=0.56s native=0.50s
OK   RC208.vrp [spd] seed=1 iters=1000 cost=7779 py=0.60s native=0.56s
OK   RC208.vrp [spd] seed=2 iters=1000 cost=7965 py=0.58s native=0.55s
OK   X-n101-k25.vrp [open] [spd] seed=1 iters=1000 cost=16134 py=0.54s native=0.48s
OK   X-n101-k25.vrp [open] [spd] seed=2 iters=1000 cost=15947 py=0.52s native=0.48s
OK   RC208.vrp [open] [spd] seed=1 iters=1000 cost=6327 py=0.51s native=0.47s
OK   RC208.vrp [open] [spd] seed=2 iters=1000 cost=6348 py=0.49s native=0.46s
OK   C1_10_1.vrp seed=1 iters=1000 cost=385264 py=0.81s native=0.84s
OK   C1_10_1.vrp seed=2 iters=1000 cost=377915 py=0.90s native=0.94s
OK   R2_10_5.vrp seed=1 iters=1000 cost=259072 py=0.80s native=0.89s
OK   R2_10_5.vrp seed=2 iters=1000 cost=252084 py=0.80s native=0.86s
OK   RC1_10_3.vrp seed=1 iters=1000 cost=329189 py=1.18s native=1.25s
OK   RC1_10_3.vrp seed=2 iters=1000 cost=345604 py=1.22s native=1.30s
OK   OkSmallPrizes.txt seed=1 iters=1000 cost=3305 py=0.03s native=0.02s
OK   OkSmallPrizes.txt seed=2 iters=1000 cost=3305 py=0.02s native=0.01s
OK   C1_10_1.vrp [open] seed=1 iters=1000 cost=224555 py=0.77s native=0.81s
OK   C1_10_1.vrp [open] seed=2 iters=1000 cost=231147 py=0.83s native=0.84s
OK   C201R0.25.vrp seed=1 iters=1000 cost=15392 py=1.42s native=1.35s
OK   C201R0.25.vrp seed=2 iters=1000 cost=15611 py=1.38s native=1.31s
OK   RC208R0.5.vrp seed=1 iters=1000 cost=17166 py=1.68s native=1.63s
OK   RC208R0.5.vrp seed=2 iters=1000 cost=17137 py=1.66s native=1.59s
OK   R211R0.75.vrp seed=1 iters=1000 cost=12868 py=1.56s native=1.52s
OK   R211R0.75.vrp seed=2 iters=1000 cost=12822 py=1.52s native=1.49s
OK   OkSmallMultipleReloadDepots.txt seed=1 iters=1000 cost=7066 py=0.03s native=0.02s
OK   OkSmallMultipleReloadDepots.txt seed=2 iters=1000 cost=7066 py=0.02s native=0.01s
OK   OkSmallMultipleTrips.txt seed=1 iters=1000 cost=9155 py=0.03s native=0.02s
OK   OkSmallMultipleTrips.txt seed=2 iters=1000 cost=9155 py=0.03s native=0.02s
OK   OkSmallReleaseTimes.txt seed=1 iters=1000 cost=10764 py=0.02s native=0.01s
OK   OkSmallReleaseTimes.txt seed=2 iters=1000 cost=10764 py=0.02s native=0.01s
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
```

## bench-node.log (last 40 lines)
```
(missing)
```

## bench-chrome.log (last 40 lines)
```
(missing)
```
