# wasm-flags run 1

- repository commit: 13d0ffbbdfc328b70b123d8e3375183a6170fbd5
- emscripten: emcc (Emscripten gcc/clang-like replacement + linker emulating GNU ld) 7.0.5 (8a4769663e53a3b44b1da03809cb079b45e032a4)
- iterations per case: PR11A 3000, X-n401-k29 2000, R1_10_1 1000, X-n1001-k43 1000; seed 1; median of 3

| variant | wasm KB | PR11A s | X-n401-k29 s | R1_10_1 s | X-n1001-k43 s | vs base (geomean) | costs equal native |
|---|---|---|---|---|---|---|---|
| native | - | 1.77 | 0.93 | 1.37 | 1.11 | - | - |
| base | 287 | 2.78 | 1.58 | 2.04 | 1.66 | 0.975 | yes |
| O2 | 368 | 2.86 | 1.68 | 2.14 | 1.62 | 1.001 | yes |
| emmalloc | 281 | 2.84 | 1.59 | 1.90 | 1.68 | 0.966 | yes |
| mimalloc | 360 | 2.72 | 1.56 | 1.93 | 1.73 | 0.963 | yes |
| lto | 287 | 3.01 | 1.72 | 2.20 | 1.62 | 1.029 | yes |
| simd | 290 | 2.85 | 1.64 | 2.41 | 1.71 | 1.039 | yes |
| base2 | 287 | 2.87 | 1.61 | 2.14 | 1.84 | 1.025 | yes |

Chrome: Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/158.0.0.0 Safari/537.36

## build failures
