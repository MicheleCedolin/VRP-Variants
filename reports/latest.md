# wasm-build run 11

- repository commit: 735a0b4b21c4024ef0ecfe4c9ef2b20d14e42c20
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
OK   RC208 seed=1 iters=1000 slices=28 cost=7779 routes=4
OK   PR11A seed=1 iters=1000 slices=28 cost=73856 routes=34
OK   X101-FSMFD seed=1 iters=1000 slices=28 cost=3694996 routes=25
```
```
OK   usage counter: only path/event, title, referrer (page views) are sent; nothing on localhost, file:, DNT or GPC
OK   page loaded, engine ready, first example selected
OK   X-n101-k25: objective 28,083, 27 routes, 1,000 iterations in 1.1 s (equals native)
OK   RC208: objective 777.9, 4 routes, 1,000 iterations in 1.1 s (equals native)
OK   PR11A: objective 7,385.6, 34 routes, 1,000 iterations in 2.1 s (equals native)
OK   X101-FSMFD: objective 3,694,996, 25 routes, 1,000 iterations in 1.1 s (equals native)
OK   csv-table: 12 customers served in 5 routes, capacities respected
OK   oversized demand is rejected with a message
OK   stop button: Stopped after 0.10 s, 91 iterations. Best objective 28,692 with 27 routes. (0.10 s)
OK   privacy page served and mentions GoatCounter
all UI checks passed
```

## speed: native vs WASM (same seed and iterations; median of 3 runs, first run in brackets)
| instance | clients | iterations | native s, median (first) | Node WASM s | Node/native | Chrome WASM s | Chrome/native | same cost in all |
|---|---|---|---|---|---|---|---|---|
| PR11A | 360 | 3000 | 2.85 (2.84) | 5.09 (5.11) | 1.79x | 5.20 (5.24) | 1.83x | yes |
| X-n401-k29 | 400 | 2000 | 1.62 (1.62) | 2.91 (2.91) | 1.80x | 2.96 (2.95) | 1.83x | yes |
| R1_10_1 | 1000 | 1000 | 2.36 (2.33) | 3.56 (3.56) | 1.51x | 3.52 (3.58) | 1.49x | yes |
| X-n1001-k43 | 1000 | 1000 | 1.84 (1.84) | 2.99 (3.00) | 1.63x | 3.00 (3.00) | 1.63x | yes |

Node: node v22.23.5

Chrome: Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/158.0.0.0 Safari/537.36

## native.log (last 40 lines)
```
compile: 18s (35 translation units)
link: 7s
```

## wasm.log (last 40 lines)
```
compile: 13s (35 translation units)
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
OK   RC208.vrp seed=1 iters=1000 cost=7779 py=0.56s native=0.54s
OK   RC208.vrp seed=2 iters=1000 cost=7965 py=0.55s native=0.53s
OK   X115-HVRP.vrp seed=1 iters=1000 cost=20078182 py=0.78s native=0.75s
OK   X115-HVRP.vrp seed=2 iters=1000 cost=None py=0.70s native=0.67s
OK   PR11A.vrp seed=1 iters=1000 cost=73856 py=1.16s native=1.09s
OK   PR11A.vrp seed=2 iters=1000 cost=74430 py=1.15s native=1.06s
OK   X-n101-50-k13.vrp seed=1 iters=1000 cost=191348 py=0.87s native=0.84s
OK   X-n101-50-k13.vrp seed=2 iters=1000 cost=191850 py=0.83s native=0.80s
OK   SmallVRPSPD.vrp seed=1 iters=1000 cost=824 py=0.02s native=0.01s
OK   SmallVRPSPD.vrp seed=2 iters=1000 cost=824 py=0.02s native=0.01s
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
PR11A 5.11s 5.08s 5.09s
X-n401-k29 2.91s 2.91s 2.92s
R1_10_1 3.56s 3.57s 3.55s
X-n1001-k43 3.00s 2.99s 2.98s
```

## bench-chrome.log (last 40 lines)
```
[http 404] http://127.0.0.1:43047/favicon.ico
[page] Failed to load resource: the server responded with a status of 404 (Not Found)
Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/158.0.0.0 Safari/537.36
PR11A 5.24s 5.20s 5.06s
X-n401-k29 2.95s 2.96s 2.96s
R1_10_1 3.58s 3.52s 3.51s
X-n1001-k43 3.00s 3.00s 3.06s
```
