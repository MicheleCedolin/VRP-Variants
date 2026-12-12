# wasm-build run 10

- repository commit: 3338cccfff56156d42346d8bed02ac5bafd196d5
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
OK   PR11A: objective 7,385.6, 34 routes, 1,000 iterations in 2.0 s (equals native)
OK   X101-FSMFD: objective 3,694,996, 25 routes, 1,000 iterations in 1.1 s (equals native)
OK   csv-table: 12 customers served in 5 routes, capacities respected
OK   oversized demand is rejected with a message
OK   stop button: Stopped after 0.10 s, 93 iterations. Best objective 28,692 with 27 routes. (0.10 s)
OK   privacy page served and mentions GoatCounter
all UI checks passed
```

## speed: native vs WASM (same seed and iterations; median of 3 runs, first run in brackets)
| instance | clients | iterations | native s, median (first) | Node WASM s | Node/native | Chrome WASM s | Chrome/native | same cost in all |
|---|---|---|---|---|---|---|---|---|
| PR11A | 360 | 3000 | 2.81 (2.80) | 4.77 (4.81) | 1.70x | 4.77 (4.87) | 1.70x | yes |
| X-n401-k29 | 400 | 2000 | 1.62 (1.62) | 2.75 (2.76) | 1.70x | 2.67 (2.69) | 1.65x | yes |
| R1_10_1 | 1000 | 1000 | 1.97 (1.97) | 3.18 (3.17) | 1.61x | 3.23 (3.23) | 1.64x | yes |
| X-n1001-k43 | 1000 | 1000 | 1.70 (1.71) | 2.69 (2.62) | 1.58x | 2.72 (2.67) | 1.60x | yes |

Node: node v22.23.5

Chrome: Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/158.0.0.0 Safari/537.36

## native.log (last 40 lines)
```
compile: 20s (35 translation units)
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
OK   RC208.vrp seed=1 iters=1000 cost=7779 py=0.61s native=0.56s
OK   RC208.vrp seed=2 iters=1000 cost=7965 py=0.58s native=0.57s
OK   X115-HVRP.vrp seed=1 iters=1000 cost=20078182 py=0.82s native=0.77s
OK   X115-HVRP.vrp seed=2 iters=1000 cost=None py=0.74s native=0.69s
OK   PR11A.vrp seed=1 iters=1000 cost=73856 py=1.13s native=1.08s
OK   PR11A.vrp seed=2 iters=1000 cost=74430 py=1.16s native=1.08s
OK   X-n101-50-k13.vrp seed=1 iters=1000 cost=191348 py=0.92s native=0.85s
OK   X-n101-50-k13.vrp seed=2 iters=1000 cost=191850 py=0.88s native=0.82s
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
PR11A 4.81s 4.74s 4.77s
X-n401-k29 2.76s 2.75s 2.75s
R1_10_1 3.17s 3.19s 3.18s
X-n1001-k43 2.62s 2.69s 2.69s
```

## bench-chrome.log (last 40 lines)
```
[http 404] http://127.0.0.1:32989/favicon.ico
[page] Failed to load resource: the server responded with a status of 404 (Not Found)
Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/158.0.0.0 Safari/537.36
PR11A 4.87s 4.77s 4.69s
X-n401-k29 2.69s 2.66s 2.67s
R1_10_1 3.23s 3.43s 3.01s
X-n1001-k43 2.67s 2.81s 2.72s
```
