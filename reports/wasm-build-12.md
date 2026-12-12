# wasm-build run 12

- repository commit: 3a43a853b0ee1f701c4cf74e6940a7a14f9b4f3a
- PyVRP: v0.14.1 (a1a9a700e104e53ba908cf81b76a3d9f7132a43c)
- job status when this step ran: success
- gcc: g++ (Ubuntu 13.3.0-6ubuntu2~24.04.1) 13.3.0
- emscripten: emcc (Emscripten gcc/clang-like replacement + linker emulating GNU ld) 7.0.5 (8a4769663e53a3b44b1da03809cb079b45e032a4)
- node: v22.23.5
- reference: pyvrp 0.14.1
- smoke wasm bytes: 119913
- engine wasm bytes: 296316
- engine js glue bytes: 11052

## distinct compiler errors in wasm.log
```
```

## browser app

- examples vs original files: identical
```
OK   X-n101-k25 seed=1 iters=1000 slices=28 cost=28083 routes=27
OK   X-n101-k25 [open] seed=1 iters=1000 slices=28 cost=15428 routes=27
OK   RC208 seed=1 iters=1000 slices=28 cost=7779 routes=4
OK   RC208 [open] seed=1 iters=1000 slices=28 cost=6327 routes=9
OK   PR11A seed=1 iters=1000 slices=28 cost=73856 routes=34
OK   PR11A [open] seed=1 iters=1000 slices=28 cost=50123 routes=38
OK   X101-FSMFD seed=1 iters=1000 slices=28 cost=3694996 routes=25
OK   X101-FSMFD [open] seed=1 iters=1000 slices=28 cost=2555879 routes=27
```
```
OK   usage counter: only path/event, title, referrer (page views) are sent; nothing on localhost, file:, DNT or GPC
OK   page loaded, engine ready, first example selected
OK   X-n101-k25: objective 28,083, 27 routes, 1,000 iterations in 0.7 s (equals native)
OK   RC208: objective 777.9, 4 routes, 1,000 iterations in 0.7 s (equals native)
OK   PR11A: objective 7,385.6, 34 routes, 1,000 iterations in 1.3 s (equals native)
OK   X101-FSMFD: objective 3,694,996, 25 routes, 1,000 iterations in 0.7 s (equals native)
OK   X-n101-k25 [open]: objective 15,428, 27 routes (equals native, no return leg drawn)
OK   RC208 [open]: objective 632.7, 9 routes (equals native, no return leg drawn)
OK   PR11A [open]: objective 5,012.3, 38 routes (equals native, no return leg drawn)
OK   X101-FSMFD [open]: objective 2,555,879, 27 routes (equals native, no return leg drawn)
OK   csv-table: 12 customers served in 5 routes, capacities respected
OK   oversized demand is rejected with a message
OK   stop button: Stopped after 0.10 s, 117 iterations. Best objective 28,692 with 27 routes. (0.08 s)
OK   privacy page served and mentions GoatCounter
all UI checks passed
```

## speed: native vs WASM (same seed and iterations; median of 3 runs, first run in brackets)
| instance | clients | iterations | native s, median (first) | Node WASM s | Node/native | Chrome WASM s | Chrome/native | same cost in all |
|---|---|---|---|---|---|---|---|---|
| PR11A | 360 | 3000 | 1.79 (1.99) | 3.43 (3.49) | 1.91x | 3.26 (3.33) | 1.82x | yes |
| X-n401-k29 | 400 | 2000 | 1.02 (1.02) | 2.00 (2.00) | 1.96x | 1.89 (1.90) | 1.85x | yes |
| R1_10_1 | 1000 | 1000 | 1.25 (1.25) | 2.33 (2.32) | 1.86x | 2.13 (2.11) | 1.70x | yes |
| X-n1001-k43 | 1000 | 1000 | 1.02 (1.03) | 1.93 (1.93) | 1.89x | 1.81 (1.81) | 1.77x | yes |

Node: node v22.23.5

Chrome: Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/158.0.0.0 Safari/537.36

## native.log (last 40 lines)
```
compile: 14s (35 translation units)
link: 5s
```

## wasm.log (last 40 lines)
```
compile: 9s (35 translation units)
link: 5s
```

## smoke-test.log (last 40 lines)
```
native: {"distance":54,"numRoutes":2,"feasible":1,"neighbourCount":15,"rngFirstSeed1":-1908319193,"rngFirstSeed42":-1908319220}
wasm  : {"distance":54,"numRoutes":2,"feasible":1,"neighbourCount":15,"rngFirstSeed1":-1908319193,"rngFirstSeed42":-1908319220}
PASS: WASM matches native and hand-computed values
```

## parity-native.log (last 40 lines)
```
OK   RC208.vrp seed=1 iters=1000 cost=7779 py=0.39s native=0.36s
OK   RC208.vrp seed=2 iters=1000 cost=7965 py=0.37s native=0.36s
OK   X115-HVRP.vrp seed=1 iters=1000 cost=20078182 py=0.54s native=0.51s
OK   X115-HVRP.vrp seed=2 iters=1000 cost=None py=0.48s native=0.46s
OK   PR11A.vrp seed=1 iters=1000 cost=73856 py=0.72s native=0.68s
OK   PR11A.vrp seed=2 iters=1000 cost=74430 py=0.70s native=0.66s
OK   X-n101-50-k13.vrp seed=1 iters=1000 cost=191348 py=0.59s native=0.57s
OK   X-n101-50-k13.vrp seed=2 iters=1000 cost=191850 py=0.58s native=0.54s
OK   SmallVRPSPD.vrp seed=1 iters=1000 cost=824 py=0.01s native=0.01s
OK   SmallVRPSPD.vrp seed=2 iters=1000 cost=824 py=0.01s native=0.01s
OK   RC208.vrp [open] seed=1 iters=1000 cost=6327 py=0.34s native=0.30s
OK   RC208.vrp [open] seed=2 iters=1000 cost=6348 py=0.32s native=0.30s
OK   X115-HVRP.vrp [open] seed=1 iters=1000 cost=14680336 py=0.52s native=0.49s
OK   X115-HVRP.vrp [open] seed=2 iters=1000 cost=14670919 py=0.49s native=0.46s
OK   PR11A.vrp [open] seed=1 iters=1000 cost=50123 py=0.58s native=0.55s
OK   PR11A.vrp [open] seed=2 iters=1000 cost=50133 py=0.62s native=0.59s
OK   X-n101-50-k13.vrp [open] seed=1 iters=1000 cost=125452 py=0.48s native=0.45s
OK   X-n101-50-k13.vrp [open] seed=2 iters=1000 cost=126431 py=0.46s native=0.44s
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
PR11A 3.49s 3.42s 3.43s
X-n401-k29 2.00s 2.00s 2.00s
R1_10_1 2.32s 2.33s 2.36s
X-n1001-k43 1.93s 1.90s 1.94s
```

## bench-chrome.log (last 40 lines)
```
[http 404] http://127.0.0.1:33463/favicon.ico
[page] Failed to load resource: the server responded with a status of 404 (Not Found)
Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/158.0.0.0 Safari/537.36
PR11A 3.33s 3.26s 3.26s
X-n401-k29 1.90s 1.89s 1.89s
R1_10_1 2.11s 2.13s 2.16s
X-n1001-k43 1.81s 1.83s 1.80s
```
