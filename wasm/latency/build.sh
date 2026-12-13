#!/usr/bin/env bash
# Build the latency engine (the GRASP + RVND solver of the LLRP repository, see PROVENANCE.md).
#
#   wasm/latency/build.sh native [outdir]   # g++: bin/llrp_fast, the command-line solver (reference)
#   wasm/latency/build.sh wasm   [outdir]   # em++: latency_engine.mjs + .wasm
#
# Same flags as the research repository (-O3 -std=c++11 -ffp-contract=off, no -march=native), so that floating-point
# results are the same everywhere.
set -euo pipefail
MODE="${1:?usage: build.sh native|wasm [outdir]}"
OUT="${2:-build/latency-$MODE}"
HERE="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$OUT"
case "$MODE" in
  native)
    "${CXX:-g++}" -O3 -std=c++11 -ffp-contract=off -o "$OUT/llrp_fast" "$HERE/llrp_fast.cpp"
    ;;
  wasm)
    "${CXX:-em++}" -O3 -std=c++11 -ffp-contract=off -fwasm-exceptions -Dmain=llrp_cli_main -w \
      "$HERE/llrp_fast.cpp" "$HERE/latency_cli.cpp" -o "$OUT/latency_engine.mjs" \
      -sMODULARIZE=1 -sEXPORT_ES6=1 -sEXPORT_NAME=createLatencyEngine -sENVIRONMENT=web,worker,node \
      -sALLOW_MEMORY_GROWTH=1 -sFORCE_FILESYSTEM=1 -sEXPORTED_FUNCTIONS=_latency_run \
      -sEXPORTED_RUNTIME_METHODS=ccall,FS,UTF8ToString
    ;;
  *) echo "unknown mode: $MODE" >&2; exit 2 ;;
esac
echo "built $MODE -> $OUT"
