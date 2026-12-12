# wasm-build run 3

- repository commit: 51cde44d48a53e9341ca2543cb7f5d946af0d09a
- PyVRP: v0.14.1 (a1a9a700e104e53ba908cf81b76a3d9f7132a43c)
- job status when this step ran: success
- gcc: g++ (Ubuntu 13.3.0-6ubuntu2~24.04.1) 13.3.0
- emscripten: emcc (Emscripten gcc/clang-like replacement + linker emulating GNU ld) 7.0.5 (8a4769663e53a3b44b1da03809cb079b45e032a4)
- node: v22.23.5
- wasm bytes: 119913
- js glue bytes: 8226

## distinct compiler errors in wasm.log
```
```

## native.log (last 40 lines)
```
compile: 20s (35 translation units)
link: 2s
```

## wasm.log (last 40 lines)
```
compile: 14s (35 translation units)
link: 3s
```

## smoke-test.log (last 40 lines)
```
native: {"distance":54,"numRoutes":2,"feasible":1,"neighbourCount":15,"rngFirstSeed1":-1908319193,"rngFirstSeed42":-1908319220}
wasm  : {"distance":54,"numRoutes":2,"feasible":1,"neighbourCount":15,"rngFirstSeed1":-1908319193,"rngFirstSeed42":-1908319220}
PASS: WASM matches native and hand-computed values
```
