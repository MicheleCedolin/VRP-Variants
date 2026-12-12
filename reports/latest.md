# wasm-build run 6

- repository commit: c41d6aeb48af1a51d67ba7bfc812d59a48f332a3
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
| PR11A | 360 | 3000 | 1.80 (1.80) | 4.68 (4.70) | 2.60x | 3.27 (3.38) | 1.82x | yes |
| X-n401-k29 | 400 | 2000 | 1.03 (1.03) | 2.64 (2.65) | 2.55x | 1.93 (1.93) | 1.87x | yes |
| R1_10_1 | 1000 | 1000 | 1.48 (1.47) | 3.19 (3.23) | 2.16x | 2.41 (2.46) | 1.63x | yes |
| X-n1001-k43 | 1000 | 1000 | 1.20 (1.18) | 2.63 (2.63) | 2.19x | 1.98 (1.98) | 1.65x | yes |

Node: node v22.23.5

Chrome: Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/158.0.0.0 Safari/537.36

## native.log (last 40 lines)
```
compile: 15s (35 translation units)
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
OK   RC208.vrp seed=1 iters=1000 cost=7779 py=0.40s native=0.38s
OK   RC208.vrp seed=2 iters=1000 cost=7965 py=0.37s native=0.35s
OK   X115-HVRP.vrp seed=1 iters=1000 cost=20078182 py=0.54s native=0.52s
OK   X115-HVRP.vrp seed=2 iters=1000 cost=None py=0.49s native=0.46s
OK   PR11A.vrp seed=1 iters=1000 cost=73856 py=0.72s native=0.67s
OK   PR11A.vrp seed=2 iters=1000 cost=74430 py=0.71s native=0.66s
OK   X-n101-50-k13.vrp seed=1 iters=1000 cost=191348 py=0.60s native=0.56s
OK   X-n101-50-k13.vrp seed=2 iters=1000 cost=191850 py=0.57s native=0.54s
OK   SmallVRPSPD.vrp seed=1 iters=1000 cost=824 py=0.01s native=0.01s
OK   SmallVRPSPD.vrp seed=2 iters=1000 cost=824 py=0.01s native=0.01s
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
PR11A 4.70s 4.68s 4.67s
X-n401-k29 2.65s 2.64s 2.61s
R1_10_1 3.23s 3.19s 3.18s
X-n1001-k43 2.63s 2.63s 2.61s
```

## bench-chrome.log (last 40 lines)
```
[http 404] http://127.0.0.1:43645/favicon.ico
[page] Failed to load resource: the server responded with a status of 404 (Not Found)
Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/158.0.0.0 Safari/537.36
PR11A 3.38s 3.25s 3.27s
X-n401-k29 1.93s 1.93s 1.90s
R1_10_1 2.46s 2.41s 2.39s
X-n1001-k43 1.98s 1.97s 1.98s
```
