# wasm-build run 7

- repository commit: 13d0ffbbdfc328b70b123d8e3375183a6170fbd5
- PyVRP: v0.14.1 (a1a9a700e104e53ba908cf81b76a3d9f7132a43c)
- job status when this step ran: success
- gcc: g++ (Ubuntu 13.3.0-6ubuntu2~24.04.1) 13.3.0
- emscripten: emcc (Emscripten gcc/clang-like replacement + linker emulating GNU ld) 7.0.5 (8a4769663e53a3b44b1da03809cb079b45e032a4)
- node: v22.23.5
- reference: pyvrp 0.14.1
- smoke wasm bytes: 119913
- engine wasm bytes: 294219
- engine js glue bytes: 10673

## distinct compiler errors in wasm.log
```
```

## speed: native vs WASM (same seed and iterations; median of 3 runs, first run in brackets)
| instance | clients | iterations | native s, median (first) | Node WASM s | Node/native | Chrome WASM s | Chrome/native | same cost in all |
|---|---|---|---|---|---|---|---|---|
| PR11A | 360 | 3000 | 2.90 (2.96) | 5.18 (5.22) | 1.79x | 4.87 (5.05) | 1.68x | yes |
| X-n401-k29 | 400 | 2000 | 1.65 (1.67) | 2.95 (2.95) | 1.80x | 2.72 (2.72) | 1.65x | yes |
| R1_10_1 | 1000 | 1000 | 2.44 (2.45) | 3.52 (3.52) | 1.44x | 3.32 (3.28) | 1.36x | yes |
| X-n1001-k43 | 1000 | 1000 | 1.82 (1.81) | 2.91 (2.97) | 1.60x | 2.79 (2.81) | 1.53x | yes |

Node: node v22.23.5

Chrome: Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/158.0.0.0 Safari/537.36

## native.log (last 40 lines)
```
compile: 20s (35 translation units)
link: 6s
```

## wasm.log (last 40 lines)
```
compile: 14s (35 translation units)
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
OK   RC208.vrp seed=1 iters=1000 cost=7779 py=0.62s native=0.56s
OK   RC208.vrp seed=2 iters=1000 cost=7965 py=0.58s native=0.55s
OK   X115-HVRP.vrp seed=1 iters=1000 cost=20078182 py=0.84s native=0.77s
OK   X115-HVRP.vrp seed=2 iters=1000 cost=None py=0.75s native=0.70s
OK   PR11A.vrp seed=1 iters=1000 cost=73856 py=1.15s native=1.08s
OK   PR11A.vrp seed=2 iters=1000 cost=74430 py=1.14s native=1.07s
OK   X-n101-50-k13.vrp seed=1 iters=1000 cost=191348 py=0.94s native=0.87s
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
PR11A 5.22s 5.18s 5.12s
X-n401-k29 2.95s 2.96s 2.95s
R1_10_1 3.52s 3.64s 3.52s
X-n1001-k43 2.97s 2.89s 2.91s
```

## bench-chrome.log (last 40 lines)
```
[http 404] http://127.0.0.1:38813/favicon.ico
[page] Failed to load resource: the server responded with a status of 404 (Not Found)
Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/158.0.0.0 Safari/537.36
PR11A 5.05s 4.87s 4.79s
X-n401-k29 2.72s 2.70s 2.73s
R1_10_1 3.28s 3.33s 3.32s
X-n1001-k43 2.81s 2.79s 2.76s
```
