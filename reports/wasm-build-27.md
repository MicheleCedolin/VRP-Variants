# wasm-build run 27

- repository commit: 1ef428cc3753367e8aa574ff6f7e7e864b5a49ad
- PyVRP: v0.14.1 (a1a9a700e104e53ba908cf81b76a3d9f7132a43c)
- job status when this step ran: failure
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

- examples vs original files: n/a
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
Traceback (most recent call last):
  File "/home/runner/work/VRP-Variants/VRP-Variants/scripts/latency_tools.py", line 13, in <module>
    import vrplib
ModuleNotFoundError: No module named 'vrplib'
```
```
