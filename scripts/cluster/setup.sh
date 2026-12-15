#!/usr/bin/env bash
# One-time set-up of the benchmark sweep on a Linux cluster whose system Python and C library are too old for the
# PyVRP wheels (PyVRP 0.14.1 needs Python 3.11 or newer and wheels for glibc 2.27 or newer; checked case: CentOS 7,
# glibc 2.17, Python 2.7). It makes a conda environment with Python 3.12 and a current C++ compiler, builds PyVRP
# 0.14.1 from source in it, builds the native driver with the same compiler, and repeats the checks of CI: the driver
# must give the same costs, distances and routes as Python PyVRP (scripts/parity.py), and the benchmark runner must
# work. The sweep is not started here.
#
#   bash scripts/cluster/setup.sh        # on the login node, from a copy of this repository; about 15 to 30 minutes
#
# Variables (all optional): CONDA_BASE (default ~/miniforge3), CONDA_ENV (vrpx), WORK (sources and builds, default
# <repository>/work), JOBS (compile jobs of the native driver, default 6: the login node is shared), INSTANCES_COMMIT (the commit of
# github.com/PyVRP/Instances that the numbers refer to).
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="$(cd "$HERE/../.." && pwd)"
CONDA_BASE="${CONDA_BASE:-$HOME/miniforge3}"
CONDA_ENV="${CONDA_ENV:-vrpx}"
JOBS="${JOBS:-6}"
WORK="${WORK:-$REPO/work}"
INSTANCES_COMMIT="${INSTANCES_COMMIT:-7474b068a8effa7f39448b241314b615c9271525}"
# shellcheck disable=SC1091
. "$REPO/PYVRP_PIN"   # PYVRP_TAG, PYVRP_COMMIT
say() { printf '\n== %s\n' "$*"; }

say "1. conda environment $CONDA_ENV"
if [ -f "$CONDA_BASE/etc/profile.d/conda.sh" ]; then
  set +u; . "$CONDA_BASE/etc/profile.d/conda.sh"; set -u
  if [ ! -d "$CONDA_BASE/envs/$CONDA_ENV" ]; then
    conda create -y -n "$CONDA_ENV" -c conda-forge --override-channels python=3.12 pip numpy matplotlib tqdm git "gxx_linux-64=13"
  fi
  set +u; conda activate "$CONDA_ENV"; set -u
else
  echo "no conda at $CONDA_BASE: using the python3 and g++ on the PATH (they must be new enough: Python >= 3.11, g++ >= 11)"
fi
python3 --version
CXX="${CXX:-$(command -v x86_64-conda-linux-gnu-g++ || command -v g++)}"
export CXX
"$CXX" --version | head -1

say "2. PyVRP $PYVRP_TAG and vrplib (PyVRP is built from source: there is no wheel for this C library)"
PYVRP_VER="${PYVRP_TAG#v}"
# What a conda environment does to the build of PyVRP (found by building it with the compiler package of conda):
#  * PyVRP asks for link-time optimisation (-flto) by default, and the "ar" of conda's binutils has no LTO plug-in: the static
#    library of spdlog gets no symbol index, its code is left out of the extension and the import fails with
#    "undefined symbol ... spdlog". PyVRP's build script passes no options on, so the build gets -fno-lto through the compiler
#    flags (the last -flto/-fno-lto wins). LTO only changes speed, not results.
#  * the compiler package sets CXXFLAGS and LDFLAGS of its own (-Wl,--gc-sections and others; older ones carry a -std=... that
#    would override the C++20 that PyVRP asks for). The build gets none of them; only the C++ library goes into the extension,
#    so that it needs nothing from the environment.
# The build uses all the processors of the machine for about a minute, at low priority.
pip_build() { env -u CFLAGS -u CPPFLAGS -u DEBUG_CXXFLAGS -u DEBUG_CFLAGS CXXFLAGS="-fno-lto" LDFLAGS="-fno-lto -static-libstdc++ -static-libgcc" \
  nice -n 10 python3 -m pip install --no-input --no-cache-dir "$@"; }
# a PyVRP that is installed but does not import (an earlier failed set-up) is built again
if python3 -I -c "import importlib.metadata as m, pyvrp; assert m.version('pyvrp') == '$PYVRP_VER'" 2>/dev/null; then
  echo "pyvrp $PYVRP_VER is already installed and imports"
else
  python3 -m pip uninstall -y pyvrp 2>/dev/null || true
  if ! pip_build "pyvrp==$PYVRP_VER" --no-binary pyvrp; then
    # Meson downloads spdlog and pybind11 while it builds, from addresses a firewall may close (codeload.github.com, wrapdb.mesonbuild.com):
    # fetch them by hand, from github.com only, and build from the unpacked source
    echo "-- the plain build failed: fetching the build dependencies by hand and building again"
    mkdir -p "$WORK/pyvrp-sdist"
    python3 -m pip download --no-input --no-deps --no-binary pyvrp -d "$WORK/pyvrp-sdist" "pyvrp==$PYVRP_VER"
    rm -rf "$WORK/pyvrp-sdist/pyvrp-$PYVRP_VER"
    tar -xzf "$WORK/pyvrp-sdist/pyvrp-$PYVRP_VER.tar.gz" -C "$WORK/pyvrp-sdist"
    python3 -I "$HERE/prefetch_subprojects.py" "$WORK/pyvrp-sdist/pyvrp-$PYVRP_VER"
    pip_build "$WORK/pyvrp-sdist/pyvrp-$PYVRP_VER"
  fi
  # it must import: this is the error of the failed build, found here and not in the parity test
  python3 -I -c "import pyvrp; print('pyvrp', pyvrp.__file__)"
fi
python3 -m pip install --no-input vrplib

say "3. sources: PyVRP $PYVRP_TAG ($PYVRP_COMMIT) and the benchmark instances ($INSTANCES_COMMIT)"
mkdir -p "$WORK"
if [ ! -d "$WORK/pyvrp-src" ]; then
  git clone -q --depth 1 --branch "$PYVRP_TAG" https://github.com/PyVRP/PyVRP.git "$WORK/pyvrp-src"
fi
test "$(git -C "$WORK/pyvrp-src" rev-parse HEAD)" = "$PYVRP_COMMIT"
if [ ! -d "$WORK/instances/.git" ]; then
  mkdir -p "$WORK/instances"
  git -C "$WORK/instances" init -q
  git -C "$WORK/instances" remote add origin https://github.com/PyVRP/Instances.git
  git -C "$WORK/instances" fetch -q --depth 1 origin "$INSTANCES_COMMIT"
  git -C "$WORK/instances" checkout -q FETCH_HEAD
fi
test "$(git -C "$WORK/instances" rev-parse HEAD)" = "$INSTANCES_COMMIT"

say "4. native driver (the compiler's own C++ library is linked in, so the binary needs nothing from the environment)"
PYVRP_SRC="$WORK/pyvrp-src" JOBS="$JOBS" EXTRA_COMPILE="-static-libstdc++ -static-libgcc" \
  nice -n 10 "$REPO/wasm/build.sh" native "$WORK/native"
NATIVE="$WORK/native/native_solve"
ldd "$NATIVE" || true

say "5. the driver against Python PyVRP (the checks of CI: identical traces, costs, distances and routes)"
D="$WORK/pyvrp-src/tests/data"
cd "$REPO"
python3 -I scripts/parity.py --native "$NATIVE" --instance "$D/RC208.vrp" "$D/PR11A.vrp" --round dimacs --seeds 1 2 --iters 1000
python3 -I scripts/parity.py --native "$NATIVE" --instance "$WORK/instances/CVRP/X-n101-k25.vrp" --round round --seeds 1 2 --iters 1000

say "6. the benchmark runner on two instances"
rm -f "$WORK/smoke.csv"
python3 -I scripts/benchmark_sets.py run --instances "$WORK/instances" --native "$NATIVE" --sets CVRP SDVRPTW \
  --limit 1 --seeds 1 --iters-per-customer 5 --out "$WORK/smoke.csv"
python3 -I scripts/benchmark_sets.py summary "$WORK/smoke.csv"

{
  echo "date: $(date -u +%FT%TZ)  host: $(hostname)"
  echo "repository commit: $(git -C "$REPO" rev-parse HEAD 2>/dev/null || echo 'not a git copy')"
  echo "python: $(python3 --version 2>&1)  pyvrp: $(python3 -c 'import importlib.metadata as m; print(m.version("pyvrp"))')"
  echo "compiler: $("$CXX" --version | head -1)"
  echo "PyVRP source: $PYVRP_COMMIT   instances: $INSTANCES_COMMIT"
  echo "native_solve: $(sha256sum "$NATIVE")"
} | tee "$WORK/setup-report.txt"
say "SET-UP OK: the driver reproduces PyVRP $PYVRP_TAG on this machine. Next: bash scripts/cluster/submit.sh smoke"
