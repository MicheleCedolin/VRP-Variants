#!/usr/bin/env bash
# The browser app's own engine layer (app/assets/model.js + engine.js) on the bundled examples:
# sliced session == one-shot == native C++ engine (exported from the original .vrp files), for closed and
# for open routes, and with fewer vehicles first (closed and open; not for the mixed fleet with fixed costs nor for the backhaul instance).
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
run() {  # id file rounding modes...   (modes: closed open fleet open+fleet)
  local id="$1" file="$2" rnd="$3"; shift 3
  for mode in "$@"; do
    arg=(); [ "$mode" != closed ] && arg=("$mode")
    flags=(${XFLAGS:-}); [[ "$mode" == *open* ]] && flags+=(open); [[ "$mode" == *fleet* ]] && flags+=(fleet)
    "$PYTHON" -I "$HERE/export_instance.py" "$file" "$TMP/$id.$mode.txt" "$rnd" "${flags[@]}"
    "$NATIVE" "$TMP/$id.$mode.txt" "$SEED" "$ITERS" - > "$TMP/$id.$mode.json"
    node "$HERE/../wasm/test/session.mjs" "$APP" "$APP/examples/$id.json" "$SEED" "$ITERS" "$TMP/$id.$mode.json" "$OUT" "${arg[@]}" || fail=1
  done
}
run X-n101-k25 "$INST/CVRP/X-n101-k25.vrp" round closed open fleet open+fleet
run RC208 "$TESTS/RC208.vrp" dimacs closed open fleet open+fleet
run PR11A "$INST/MDVRPTW/PR11A.vrp" dimacs closed open fleet open+fleet
run X101-FSMFD "$INST/HFVRP/X101-FSMFD.vrp" round closed open
run X-n101-50-k13 "$TESTS/X-n101-50-k13.vrp" round closed open
run lc101 "$INST/PDPTW/Li100/lc101.vrp" exact closed open fleet open+fleet
# optional customers with prizes (the objective is the distance plus the prizes of the customers left out)
run C1_10_1 "$INST/PCVRPTW/C1_10_1.vrp" dimacs closed open
# several trips per vehicle (reloading at the depot) and release times; open routes and fewer vehicles first are not offered
run C201R0.25 "$INST/MTVRPTWR/C201R0.25.vrp" dimacs closed
# site-dependent vehicles (each vehicle type may serve only some customers; distances scaled by 1000); fewer vehicles first is not offered
run PR01-SD "$INST/SDVRPTW/PR01.vrp" exact closed open
# client groups (exactly one customer of every group is visited; coordinates are integers); fewer vehicles first is not offered
run M-n101-k10-C34-V4 "$INST/GVRP/M-n101-k10-C34-V4.vrp" round closed open
# simultaneous pickup and delivery: the pickups are derived by export_instance.spd_pickups (seed 1), as in the example
XFLAGS=spd run X-n101-k25-SPD "$INST/CVRP/X-n101-k25.vrp" round closed open fleet open+fleet
exit "$fail"
