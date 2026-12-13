#!/usr/bin/env bash
# The native latency engine on the CMT instances, checked with the code of the CCVRP repository (independent of the app's
# JavaScript and of scripts/latency_tools.py): every customer once, capacity, at most K routes, and the sum of arrival
# times against the best-known value. Same flags and seed as the app (model.js LATENCY_FLAGS, which must equal the Python
# string), an iteration limit instead of a time limit, so the result does not depend on the speed of the machine.
#
#   scripts/ci_latency_check.sh <llrp_fast binary> <CCVRP checkout> [iterations]
# PYTHON: an interpreter with vrplib and numpy installed (CI: the .venv of the parity steps)
set -euo pipefail
BIN="$(realpath "${1:?native llrp_fast}")"
CC="$(realpath "${2:?CCVRP checkout}")"
ITERS="${3:-120}"
HERE="$(cd "$(dirname "$0")" && pwd)"
PYTHON="${PYTHON:-python3}"
APP="$HERE/../app"
FLAGS="$("$PYTHON" -I "$HERE/latency_tools.py" flags)"
JSFLAGS="$(node --input-type=module -e "import { LATENCY_FLAGS } from '$APP/assets/model.js'; console.log(LATENCY_FLAGS);")"
test "$FLAGS" = "$JSFLAGS" || { echo "FAIL: the engine flags of model.js and scripts/latency_tools.py differ"; exit 1; }
echo "engine flags equal in model.js and latency_tools.py"
TMP="$(mktemp -d)"
fail=0
for spec in "CMT1 5 2230.35" "CMT2 10 2391.63" "CMT3 8 4045.42" "CMT4 12 4987.52"; do
  set -- $spec
  name=$1; k=$2; bks=$3
  "$PYTHON" -I "$HERE/latency_tools.py" inst "$CC/data/ccvrp/CMT/$name.vrp" "$k" "$name" "$bks" > "$TMP/$name.inst"
  # shellcheck disable=SC2086
  "$BIN" --instance "$TMP/$name.inst" --seed 1 $FLAGS --max-iter "$ITERS" --time 600 --out "$TMP/$name" > "$TMP/$name.log" 2>&1
  "$PYTHON" -I - "$CC" "$name" "$k" "$bks" "$TMP/$name.log" <<'PY' || fail=1
import re, sys
sys.path.insert(0, sys.argv[1] + "/src")
from ccvrp.io import read_instance, check_solution, ccvrp_objective
cc, name, k, bks, log = sys.argv[1:6]
k, bks = int(k), float(bks)
inst = read_instance(f"{cc}/data/ccvrp/CMT/{name}.vrp")
routes = [[0] + [int(v) + 1 for v in m.group(1).split()] for m in map(lambda l: re.match(r"route depot=0 load=\S+ : (.*)", l), open(log)) if m]
errors = check_solution(inst, routes, max_vehicles=k)
obj = ccvrp_objective(inst, routes)
gap = 100 * (obj - bks) / bks
engine = float(re.search(r"^final_cost (\S+)", open(log).read(), re.M).group(1))
ok = not errors and len(routes) <= k and abs(engine - obj) < 1e-6 * obj and gap < 0.3
print(f"{'OK  ' if ok else 'FAIL'} {name}: {len(routes)} routes (K = {k}), objective {obj:.4f}, engine {engine:.4f}, best known {bks}, gap {gap:+.4f} %", errors or "")
sys.exit(0 if ok else 1)
PY
done
rm -rf "$TMP"
exit $fail
