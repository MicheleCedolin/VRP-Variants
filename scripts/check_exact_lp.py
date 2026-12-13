#!/usr/bin/env python3
"""Solve the LP files written by wasm/test/exact.test.mjs (--lp-dir=DIR) with the native HiGHS (highspy) and
compare each optimum with the one found by the WebAssembly HiGHS in the browser code path.

    pip install highspy
    python3 scripts/check_exact_lp.py DIR
"""
import json
import sys
from pathlib import Path

import highspy


def main(d: Path) -> int:
    files = sorted(d.glob("*.lp"))
    if not files:
        print("no LP files in", d)
        return 1
    bad = 0
    for lp in files:
        want = json.loads(lp.with_suffix(".json").read_text())["optimum"]
        h = highspy.Highs()
        h.setOptionValue("output_flag", False)
        h.setOptionValue("mip_rel_gap", 0.0)
        h.setOptionValue("mip_abs_gap", 1e-9)
        h.readModel(str(lp))
        h.run()
        got = h.getInfo().objective_function_value
        ok = abs(got - want) < 1e-6 * max(1.0, abs(want)) + 1e-6
        bad += not ok
        print(f"{lp.name:28s} native {got:12.4f}  wasm {want:12.4f}  {'ok' if ok else 'DIFFERENT'}")
    print(f"{len(files) - bad}/{len(files)} models agree")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(Path(sys.argv[1])))
