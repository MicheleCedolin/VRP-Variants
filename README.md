# VRP-Variants

Browser-based solvers and a Learn guide for **vehicle routing problem (VRP) variants**: time windows, heterogeneous fleets, open routes, multi-depot with time windows and more. Everything is meant to run client-side in the browser (WebAssembly), with a worked explanation of every model next to the solver.

> **Status: early development.** A first browser app is live at <https://michelecedolin.com/VRP-Variants/> (CVRP, VRPTW, multi-depot, heterogeneous fleet, backhauls, pickup and delivery with time windows, open routes, fewer vehicles first; solves in your browser, the instance data stay on your computer). The engine is a C++ port of the PyVRP 0.14.1 solver loop (iterated local search, penalty manager, default operators) on top of the unmodified PyVRP core, with a C API (`wasm/src/pyvrp_engine.h`). At the same seed it reproduces Python PyVRP 0.14.1 iteration by iteration, and the WebAssembly build reproduces the native one. See the `wasm-build` workflow and the `ci-reports` branch.

## How this relates to VRP Solver

[VRP Solver](https://github.com/MicheleCedolin/VRP-Learn) stays the app for the capacitated VRP and the multi-depot VRP, with its validated HGS/HiGHS engines and 31 teaching heuristics. This repository is a separate app for everything else, so the validated core of VRP Solver is not touched and each app has its own version, validation record and citation.

## Scope

| Order | Variant | Open benchmarks (PyVRP/Instances) |
|---|---|---|
| 1 | Open VRP (OVRP) | In the app (open routes, with an option for the usual hierarchical objective: fewer vehicles first, then distance); literature comparison below |
| 2 | VRPTW and MDVRPTW | Solomon, Gehring-Homberger, MDVRPTW |
| 3 | Heterogeneous fleet (HFVRP) | HFVRP |
| 4 | Backhauls (VRPB) and pickup and delivery with time windows (PDPTW) | In the app: VRPB example X-n101-50-k13, PDPTW example lc101 (Li and Lim); the engine reproduces Python PyVRP on lc101, lr101, lrc101, lc201, lr201 and a 200-request instance |
| 5 | Simultaneous pickup and delivery, optional clients, prizes | Not yet |

Results produced by the WebAssembly port will be reported as results of VRP-Variants, not as results of PyVRP.

## Verify the engine against Python PyVRP

```bash
pip install pyvrp==0.14.1 vrplib
PYVRP_SRC="$PWD/pyvrp-src" wasm/build.sh native build/native   # also builds build/native/native_solve
D=pyvrp-src/tests/data
python3 -I scripts/parity.py --native build/native/native_solve \
  --instance $D/RC208.vrp $D/X115-HVRP.vrp $D/PR11A.vrp --round dimacs --seeds 1 2 --iters 1000
```

`scripts/parity.py` compares, per instance and seed, the per-iteration trace (current, candidate and best penalised cost and feasibility, as in PyVRP's `Statistics`) and the final solution. The exporter (`scripts/export_instance.py`) refuses instances with features the engine does not support yet (optional clients and shipments, release times, groups, reload depots, several routing profiles), so a comparison never silently covers a different problem.

## OVRP against the literature (work in progress)

The open VRP is usually reported with a hierarchical objective, fleet size first and then distance, on the 16 Christofides and Fisher instances and the 8 Golden et al. instances; Christofides route-duration limits are multiplied by 0.9 (Vidal et al. 2014, electronic companion, tables 17 and 18, from which the best known values in the script are taken). `scripts/ovrp_benchmark.py` runs the native engine on these files (not included here, download them from the authors' pages) with open routes and "fewer vehicles first".

Single seed, 15 to 60 s per instance: the fleet size equals the best known on 23 of 24 instances (p13 needs 12 instead of 11 vehicles in a 20 s run); among those 23 the distance is within 1 % of the best known on 14 and within 2 % on 21 (mean gap 1.3 %), and clearly worse on p05 (+8.5 %) and pr07 (+6.9 %). On p13 a 65 s run reached 11 vehicles, but with a distance about 6 % above the best known. These are short runs of a general solver with the penalty settings of PyVRP, not the specialised OVRP algorithms of the literature, so they must not be read as new best results. Other ways to put the fleet first (a smaller per-vehicle cost, the best known fleet as a hard limit, a two-stage search) were compared in a small experiment, see [docs/ovrp-fleet-experiment.md](docs/ovrp-fleet-experiment.md); the app keeps the per-vehicle cost, and the experiment modes (`--mode`, `--m-scale`) are not part of the app.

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

MIT, see `LICENSE`. Cite this software with `CITATION.cff` (GitHub's "Cite this repository"); the DOI will be added after the first release is archived on Zenodo (`.zenodo.json` holds the metadata). The site works offline once it has been opened online: a service worker (`scripts/make_sw.py`, generated at deploy time) keeps the app files on the device. This project compiles PyVRP (MIT, see `THIRD_PARTY_NOTICES.md`); please also cite Wouda, Lan and Kool (2024), *PyVRP: A High-Performance VRP Solver Package*, INFORMS Journal on Computing 36(4), [doi:10.1287/ijoc.2023.0055](https://doi.org/10.1287/ijoc.2023.0055).

Author: Michele Cedolin, [michelecedolin.com](https://michelecedolin.com).
