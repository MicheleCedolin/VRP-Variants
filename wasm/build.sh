#!/usr/bin/env bash
# Build the PyVRP core (libpyvrp + libsearch, sources listed in wasm/sources.txt) and the smoke test.
#
#   PYVRP_SRC=/path/to/pyvrp-v0.14.1 wasm/build.sh native [outdir]   # g++, reference run
#   PYVRP_SRC=/path/to/pyvrp-v0.14.1 wasm/build.sh wasm   [outdir]   # em++, WebAssembly
#
# Logging is compiled out (PYVRP_LOG_LEVEL=6) and replaced by a stub header, so spdlog is not needed.
set -euo pipefail

MODE="${1:?usage: build.sh native|wasm [outdir]}"
OUT="${2:-build/$MODE}"
: "${PYVRP_SRC:?set PYVRP_SRC to a PyVRP checkout}"
HERE="$(cd "$(dirname "$0")" && pwd)"
JOBS="${JOBS:-$(nproc)}"

case "$MODE" in
  native) CXX="${CXX:-g++}"; EXTRA="" ;;
  wasm)
    # Emscripten ships a recent libc++, which no longer includes <algorithm>, <vector>, ... transitively.
    # PyVRP v0.14.1 relies on libstdc++ doing so, so the headers are force-included instead of patching PyVRP.
    CXX="${CXX:-em++}"
    EXTRA="-fwasm-exceptions"
    for h in algorithm array cmath cstddef cstdint functional iostream limits map memory numeric optional \
             set sstream stdexcept string unordered_map unordered_set utility vector; do
      EXTRA="$EXTRA -include $h"
    done
    ;;
  *) echo "unknown mode: $MODE" >&2; exit 2 ;;
esac

# Experiment knobs (defaults reproduce the validated build): OPT, EXTRA_COMPILE (compile and link),
# EXTRA_LINK (engine link only, e.g. -sMALLOC=mimalloc).
OPT="${OPT:--O3}"
FLAGS_STR="-std=c++20 $OPT -DNDEBUG -DPYVRP_LOG_LEVEL=6 -w -I$HERE/stubs -I$PYVRP_SRC/pyvrp/cpp $EXTRA ${EXTRA_COMPILE:-}"
export CXX FLAGS_STR PYVRP_SRC OUT

# REUSE_CORE=1 keeps the compiled core objects of an earlier run (development only).
if [ "${REUSE_CORE:-0}" = 1 ] && [ -d "$OUT/obj" ]; then
  echo "compile: reusing $(ls "$OUT"/obj/*.o | wc -l) core objects"
else
  rm -rf "$OUT"
  mkdir -p "$OUT/obj"
  SECONDS=0
  # Compile the 35 core translation units in parallel.
  xargs -P "$JOBS" -I{} sh -c 'obj="$OUT/obj/$(echo {} | tr / _).o"; $CXX $FLAGS_STR -c "$PYVRP_SRC/{}" -o "$obj"' < "$HERE/sources.txt"
  echo "compile: ${SECONDS}s ($(wc -l < "$HERE/sources.txt") translation units)"
fi

SECONDS=0
if [ "$MODE" = native ]; then
  # shellcheck disable=SC2086
  $CXX $FLAGS_STR "$HERE/src/smoke.cpp" "$HERE/test/native_main.cpp" "$OUT"/obj/*.o -o "$OUT/smoke"
  # shellcheck disable=SC2086
  $CXX $FLAGS_STR "$HERE/src/pyvrp_engine.cpp" "$HERE/test/native_solve.cpp" "$OUT"/obj/*.o -o "$OUT/native_solve"
else
  EXPORTS="_pyvrp_smoke_distance,_pyvrp_smoke_num_routes,_pyvrp_smoke_feasible,_pyvrp_smoke_neighbour_count,_pyvrp_smoke_rng_first"
  # shellcheck disable=SC2086
  $CXX $FLAGS_STR "$HERE/src/smoke.cpp" "$OUT"/obj/*.o -o "$OUT/pyvrp_smoke.mjs" \
    -sMODULARIZE=1 -sEXPORT_ES6=1 -sEXPORT_NAME=createPyVRP -sENVIRONMENT=web,worker,node \
    -sALLOW_MEMORY_GROWTH=1 -sEXPORTED_FUNCTIONS="$EXPORTS"

  ENGINE_EXPORTS="_malloc,_free,_pv_instance_create,_pv_instance_create_pd,_pv_instance_create_x,_pv_instance_free,_pv_solve,_pv_solve_simple,_pv_session_create,_pv_session_step,_pv_session_iterations,_pv_session_best_feasible,_pv_session_best_cost,_pv_session_runtime,_pv_session_result,_pv_session_free,_pv_result_free,_pv_result_feasible,\
_pv_result_cost,_pv_result_distance,_pv_result_iterations,_pv_result_runtime,_pv_result_num_routes,\
_pv_result_route_length,_pv_result_route,_pv_result_route_vehicle_type,_pv_last_error"
  # shellcheck disable=SC2086
  $CXX $FLAGS_STR "$HERE/src/pyvrp_engine.cpp" "$OUT"/obj/*.o -o "$OUT/vrp_engine.mjs" \
    -sMODULARIZE=1 -sEXPORT_ES6=1 -sEXPORT_NAME=createVrpEngine -sENVIRONMENT=web,worker,node \
    -sALLOW_MEMORY_GROWTH=1 -sWASM_BIGINT=1 -sEXPORTED_FUNCTIONS="$ENGINE_EXPORTS" \
    -sEXPORTED_RUNTIME_METHODS=HEAP8,HEAP32,HEAPU32,HEAPF64,HEAP64,UTF8ToString ${EXTRA_LINK:-}
fi
echo "link: ${SECONDS}s"
