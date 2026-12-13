# Third-party notices

This project compiles the C++ core of **PyVRP** (version pinned in `PYVRP_PIN`) to WebAssembly. PyVRP is distributed under the MIT License, reproduced below. PyVRP itself builds on HGS-CVRP (Vidal, 2022) and HGS-DIMACS (ORTEC).

PyVRP: https://github.com/PyVRP/PyVRP

If you use results from this project, please also cite PyVRP: Wouda, N. A., Lan, L., Kool, W. (2024). PyVRP: A High-Performance VRP Solver Package. INFORMS Journal on Computing 36(4). https://doi.org/10.1287/ijoc.2023.0055

---

MIT License

- Copyright (c) 2020, Thibaut Vidal (HGS-CVRP)
- Copyright (c) 2022, ORTEC (HGS-DIMACS)
- Copyright (c) since 2022, PyVRP contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

---

## HiGHS (exact solution of small instances)

The "Exact solution" card runs **HiGHS**, a solver for linear and mixed-integer programs, in your browser, in the build of the npm package **highs** (highs-js, version 1.16.0, by Ophir Lovasoa) in `app/assets/highs/` (`highs.mjs` is its `highs.js` with the last line changed to an ES module export, `highs.wasm` is unchanged). HiGHS is distributed under the MIT License; the licence text of the package is in `app/assets/highs/LICENSE`.

HiGHS: https://highs.dev. If you use results from the exact solver, please also cite: Huangfu, Q. and Hall, J. A. J. (2018). Parallelizing the dual revised simplex method. Mathematical Programming Computation 10(1), 119-142. https://doi.org/10.1007/s12532-017-0130-5

---

## Latency engine and CMT instances

- `wasm/latency/llrp_fast.cpp` and `poolsp.hpp` are copies, unchanged, of files of https://github.com/MicheleCedolin/Latency-Location-Routing-Problem (MIT License, same author as this repository); see `wasm/latency/PROVENANCE.md` for the commit and the SHA-256 of each file.
- The CMT instances used as latency examples (CMT1, CMT3, CMT4: Christofides, Mingozzi and Toth 1979) are the files distributed with HGS-CVRP (https://github.com/vidalt/HGS-CVRP, MIT License, Copyright (c) 2020 Thibaut Vidal), as collected in https://github.com/MicheleCedolin/CCVRP together with the fleet sizes and best-known values of the literature.
