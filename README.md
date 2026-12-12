# VRP-Variants

Browser-based solvers and a Learn guide for **vehicle routing problem (VRP) variants**: time windows, heterogeneous fleets, open routes, multi-depot with time windows and more. Everything is meant to run client-side in the browser (WebAssembly), with a worked explanation of every model next to the solver.

> **Status: early development (milestone 0).** There is no app yet. The first goal is to show that the C++ core of [PyVRP](https://github.com/PyVRP/PyVRP) builds to WebAssembly and reproduces the native build exactly. See the `wasm-build` workflow and the `ci-reports` branch.

## How this relates to VRP Solver

[VRP Solver](https://github.com/MicheleCedolin/VRP-Learn) stays the app for the capacitated VRP and the multi-depot VRP, with its validated HGS/HiGHS engines and 31 teaching heuristics. This repository is a separate app for everything else, so the validated core of VRP Solver is not touched and each app has its own version, validation record and citation.

## Planned scope (not yet implemented)

| Order | Variant | Open benchmarks (PyVRP/Instances) |
|---|---|---|
| 1 | Open VRP (OVRP) | CVRP set, open-route cost convention to be fixed |
| 2 | VRPTW and MDVRPTW | Solomon, Gehring-Homberger, MDVRPTW |
| 3 | Heterogeneous fleet (HFVRP) | HFVRP |
| 4 | Backhaul, simultaneous pickup and delivery, PDPTW | VRPB, PDPTW |

Results produced by the WebAssembly port will be reported as results of VRP-Variants, not as results of PyVRP.

## Build the milestone-0 smoke test

```bash
git clone --depth 1 --branch "$(grep PYVRP_TAG PYVRP_PIN | cut -d= -f2)" https://github.com/PyVRP/PyVRP.git pyvrp-src
PYVRP_SRC="$PWD/pyvrp-src" wasm/build.sh native build/native   # g++ reference
build/native/smoke                                              # prints the reference values
PYVRP_SRC="$PWD/pyvrp-src" wasm/build.sh wasm build/wasm        # needs the Emscripten SDK
node wasm/test/smoke.mjs build/wasm/pyvrp_smoke.mjs <(build/native/smoke)
```

The same steps run in GitHub Actions on every change under `wasm/`.

## License and citation

MIT, see `LICENSE`. This project compiles PyVRP (MIT, see `THIRD_PARTY_NOTICES.md`); please also cite Wouda, Lan and Kool (2024), *PyVRP: A High-Performance VRP Solver Package*, INFORMS Journal on Computing 36(4), [doi:10.1287/ijoc.2023.0055](https://doi.org/10.1287/ijoc.2023.0055).

Author: Michele Cedolin, [michelecedolin.com](https://michelecedolin.com).
