# wasm-flags run 2

- repository commit: 735a0b4b21c4024ef0ecfe4c9ef2b20d14e42c20
- emscripten: emcc (Emscripten gcc/clang-like replacement + linker emulating GNU ld) 7.0.5 (8a4769663e53a3b44b1da03809cb079b45e032a4)
- iterations per case: PR11A 3000, X-n401-k29 2000, R1_10_1 1000, X-n1001-k43 1000; seed 1; median of 3

| variant | wasm KB | PR11A s | X-n401-k29 s | R1_10_1 s | X-n1001-k43 s | vs base (geomean) | costs equal native |
|---|---|---|---|---|---|---|---|
| native | - | 1.65 | 0.96 | 1.41 | 1.08 | - | - |
| base | 289 | 3.17 | 1.75 | 2.60 | 1.98 | 1.058 | yes |
| O2 | 371 | 3.18 | 1.72 | 2.07 | 1.65 | 0.952 | yes |
| emmalloc | 283 | 2.92 | 1.66 | 2.09 | 1.79 | 0.945 | yes |
| mimalloc | 362 | 3.15 | 1.83 | 2.07 | 1.66 | 0.967 | yes |
| lto | 288 | 2.74 | 1.61 | 1.84 | 1.56 | 0.864 | yes |
| simd | 292 | 3.05 | 1.78 | 2.26 | 1.83 | 0.996 | yes |
| base2 | 289 | 3.04 | 1.69 | 2.09 | 1.67 | 0.941 | yes |

Chrome: Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/158.0.0.0 Safari/537.36

## build failures
