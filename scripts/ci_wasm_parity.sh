#!/usr/bin/env bash
# WASM engine vs native engine, case by case, through the same C API.
#
#   scripts/ci_wasm_parity.sh <native_solve> <vrp_engine.mjs> <iters> <instance.vrp>...
#
# For every instance and seed the native engine writes the reference result and
# per-iteration trace; wasm/test/engine.mjs runs the WebAssembly module (in Node)
# and must reproduce both exactly. Needs pyvrp + vrplib in $PYTHON (to export).
set -euo pipefail

NATIVE="$1"; MOD="$2"; ITERS="$3"; shift 3
PYTHON="${PYTHON:-python3}"
SEEDS="${SEEDS:-1 2}"
HERE="$(cd "$(dirname "$0")" && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

fail=0
for f in "$@"; do
  name="$(basename "$f")"
  "$PYTHON" -I "$HERE/export_instance.py" "$f" "$TMP/$name.txt" dimacs
  for seed in $SEEDS; do
    "$NATIVE" "$TMP/$name.txt" "$seed" "$ITERS" "$TMP/$name.$seed.csv" > "$TMP/$name.$seed.json"
    node "$HERE/../wasm/test/engine.mjs" "$MOD" "$TMP/$name.txt" "$seed" "$ITERS" \
      "$TMP/$name.$seed.json" "$TMP/$name.$seed.csv" || fail=1
  done
done
exit "$fail"
