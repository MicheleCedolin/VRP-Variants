#!/usr/bin/env bash
# The browser app's own engine layer (app/assets/model.js + engine.js) on the four bundled examples:
# sliced session == one-shot == native C++ engine (exported from the original .vrp files), for closed and
# for open routes.
#
#   scripts/ci_app_parity.sh <native_solve> <app dir> <iters> <out.json> <instances dir> <pyvrp tests/data dir>
set -euo pipefail
NATIVE="$1"; APP="$2"; ITERS="$3"; OUT="$4"; INST="$5"; TESTS="$6"
PYTHON="${PYTHON:-python3}"
SEED="${SEED:-1}"
HERE="$(cd "$(dirname "$0")" && pwd)"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
rm -f "$OUT"

fail=0
run() {  # id file rounding
  for mode in closed open; do
    arg=(); [ "$mode" = open ] && arg=(open)
    "$PYTHON" -I "$HERE/export_instance.py" "$2" "$TMP/$1.$mode.txt" "$3" "${arg[@]}"
    "$NATIVE" "$TMP/$1.$mode.txt" "$SEED" "$ITERS" - > "$TMP/$1.$mode.json"
    node "$HERE/../wasm/test/session.mjs" "$APP" "$APP/examples/$1.json" "$SEED" "$ITERS" "$TMP/$1.$mode.json" "$OUT" "${arg[@]}" || fail=1
  done
}
run X-n101-k25 "$INST/CVRP/X-n101-k25.vrp" round
run RC208 "$TESTS/RC208.vrp" dimacs
run PR11A "$INST/MDVRPTW/PR11A.vrp" dimacs
run X101-FSMFD "$INST/HFVRP/X101-FSMFD.vrp" round
exit "$fail"
