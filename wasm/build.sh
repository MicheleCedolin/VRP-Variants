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

FLAGS_STR="-std=c++20 -O3 -DNDEBUG -DPYVRP_LOG_LEVEL=6 -w -I$HERE/stubs -I$PYVRP_SRC/pyvrp/cpp $EXTRA"
export CXX FLAGS_STR PYVRP_SRC OUT

rm -rf "$OUT"
mkdir -p "$OUT/obj"
SECONDS=0

# Compile the 35 core translation units in parallel.
xargs -P "$JOBS" -I{} sh -c 'obj="$OUT/obj/$(echo {} | tr / _).o"; $CXX $FLAGS_STR -c "$PYVRP_SRC/{}" -o "$obj"' < "$HERE/sources.txt"
echo "compile: ${SECONDS}s ($(wc -l < "$HERE/sources.txt") translation units)"

SECONDS=0
if [ "$MODE" = native ]; then
  # shellcheck disable=SC2086
  $CXX $FLAGS_STR "$HERE/src/smoke.cpp" "$HERE/test/native_main.cpp" "$OUT"/obj/*.o -o "$OUT/smoke"
else
  EXPORTS="_pyvrp_smoke_distance,_pyvrp_smoke_num_routes,_pyvrp_smoke_feasible,_pyvrp_smoke_neighbour_count,_pyvrp_smoke_rng_first"
  # shellcheck disable=SC2086
  $CXX $FLAGS_STR "$HERE/src/smoke.cpp" "$OUT"/obj/*.o -o "$OUT/pyvrp_smoke.mjs" \
    -sMODULARIZE=1 -sEXPORT_ES6=1 -sEXPORT_NAME=createPyVRP -sENVIRONMENT=web,worker,node \
    -sALLOW_MEMORY_GROWTH=1 -sEXPORTED_FUNCTIONS="$EXPORTS"
fi
echo "link: ${SECONDS}s"
