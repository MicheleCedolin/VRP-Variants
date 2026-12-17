#!/usr/bin/env bash
# Submits, collects or reports the benchmark sweep on a Grid Engine cluster (qsub).
#
#   bash scripts/cluster/submit.sh smoke                 # 2 tasks, 3 instances, a few minutes: does everything work in the queue?
#   bash scripts/cluster/submit.sh full [SHARDS] [AT_ONCE]
#                                                         # the whole sweep; defaults: 32 shards, 32 tasks at once
#   bash scripts/cluster/submit.sh status [TAG]          # runs finished per shard (rows in the CSV files); TAG: the newest full run
#   bash scripts/cluster/submit.sh collect [TAG]         # one CSV of all shards and the summary table
#
# Settings by variables: SEEDS ("1 2 3 4 5"), IPC (iterations per customer, 50), SETS (all sets), TAG (run name),
# LIMIT (only this many instances per set, for a pilot), CHECKPOINTS (e.g. "50 100 200 500": also the best cost and the
# seconds at these budgets, each at most IPC; the run then needs the native_solve of commit "checkpoints" or later),
# TIMEOUT (seconds allowed for one run, default 7200: raise it for 500 iterations per customer on the large pickup-and-delivery sets),
# REF (with collect: CSV of an earlier sweep) and REF_AT (its budget in iterations per customer, default 50): the costs of
# that checkpoint must equal the earlier ones.
# The number of tasks at once (qsub -tc) keeps the sweep to a part of the shared queue; the shards are balanced
# (largest instances first, every N-th), so that they finish at about the same time. Do not change SHARDS when a run is
# continued: a shard is identified by its number.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="$(cd "$HERE/../.." && pwd)"
WORK="${WORK:-$REPO/work}"
CONDA_BASE="${CONDA_BASE:-$HOME/miniforge3}"
CONDA_ENV="${CONDA_ENV:-vrpx}"
MODE="${1:?usage: submit.sh smoke|full|status|collect}"
# status and collect without a name: the newest run that is not a smoke run (not the run of today's date, which may not exist)
latest_run() { ls -1t "$WORK/runs" 2>/dev/null | grep -v '^smoke$' | head -1; }
# the login shell of an old cluster has no python3: every mode that needs it gets the environment of setup.sh
if [ -f "$CONDA_BASE/etc/profile.d/conda.sh" ]; then
  set +u; . "$CONDA_BASE/etc/profile.d/conda.sh"; conda activate "$CONDA_ENV"; set -u
fi

case "$MODE" in
  smoke|full)
    if [ "$MODE" = smoke ]; then
      TAG="${TAG:-smoke}"; SHARDS=2; AT_ONCE=2
      SETS="${SETS:-CVRP SDVRPTW GVRP}"; SEEDS="${SEEDS:-1}"; IPC="${IPC:-20}"; LIMIT=1; CHECKPOINTS="${CHECKPOINTS:-}"; TIMEOUT="${TIMEOUT:-}"
    else
      SHARDS="${2:-32}"; AT_ONCE="${3:-32}"
      TAG="${TAG:-full-$(date +%Y%m%d)}"
      SETS="${SETS:-$(python3 -I -c "import sys; sys.path.insert(0, '$REPO/scripts'); import benchmark_sets as b; print(' '.join(b.SETS))")}"
      SEEDS="${SEEDS:-1 2 3 4 5}"; IPC="${IPC:-50}"; LIMIT="${LIMIT:-}"; CHECKPOINTS="${CHECKPOINTS:-}"; TIMEOUT="${TIMEOUT:-}"
    fi
    test -x "$WORK/native/native_solve" || { echo "run scripts/cluster/setup.sh first"; exit 1; }
    for c in $CHECKPOINTS; do
      awk -v c="$c" -v m="$IPC" 'BEGIN { exit !(c + 0 > 0 && c + 0 <= m + 0) }' || { echo "checkpoint $c must be above 0 and at most IPC=$IPC"; exit 1; }
    done
    if [ -n "$CHECKPOINTS" ]; then
      probe="$("$WORK/native/native_solve" /dev/null 1 1 checkpoints=0 2>&1 || true)"   # a driver with checkpoints refuses the 0 before it reads the file
      case "$probe" in
        *"bad checkpoint"*) ;;
        *) echo "this native_solve does not know checkpoints: git pull, then bash scripts/cluster/setup.sh (it rebuilds the binary)"; exit 1 ;;
      esac
    fi
    RUN="$WORK/runs/$TAG"
    if [ -e "$RUN/config.sh" ] && ! cmp -s <(printf 'SHARDS=%s\n' "$SHARDS") <(grep '^SHARDS=' "$RUN/config.sh"); then
      echo "run $TAG exists with another number of shards; use another TAG"; exit 1
    fi
    mkdir -p "$RUN/logs"
    cat > "$RUN/config.sh" <<CFG
REPO="$REPO"
CONDA_BASE="$CONDA_BASE"
CONDA_ENV="$CONDA_ENV"
SHARDS=$SHARDS
SETS="$SETS"
SEEDS="$SEEDS"
IPC="$IPC"
LIMIT="$LIMIT"
CHECKPOINTS="$CHECKPOINTS"
TIMEOUT="$TIMEOUT"
CFG
    echo "run $TAG: $SHARDS shards, $AT_ONCE tasks at once, sets [$SETS], seeds [$SEEDS], $IPC iterations per customer${CHECKPOINTS:+, checkpoints [$CHECKPOINTS]}${TIMEOUT:+, $TIMEOUT s per run at most}"
    TC=(-tc "$AT_ONCE")
    if ! qsub -help 2>&1 | grep -q -e '-tc'; then
      # no limit on running tasks of an array job: the number of shards is the number of tasks at once
      if [ "$SHARDS" -gt "$AT_ONCE" ]; then
        echo "this qsub has no -tc (tasks at once), so all shards run at the same time: use the same number for both, e.g. full $AT_ONCE $AT_ONCE"; exit 1
      fi
      TC=()
    fi
    # a task that was running on a node that fails or is restarted is queued again by the scheduler (the script continues
    # where it stopped); only if this qsub knows the option
    RERUN=()
    if qsub -help 2>&1 | grep -q -e '-r y'; then RERUN=(-r y); fi
    qsub -t "1-$SHARDS" ${TC[@]+"${TC[@]}"} ${RERUN[@]+"${RERUN[@]}"} -N "vrp-$TAG" -o "$RUN/logs" -v "TAG=$TAG,WORK=$WORK" "$HERE/sweep.sh"
    echo "watch: qstat -u \$USER      progress: bash scripts/cluster/submit.sh status $TAG"
    ;;
  status)
    TAG="${2:-${TAG:-$(latest_run)}}"
    started=0
    for f in "$WORK/runs/$TAG"/results/shard*.csv; do
      [ -e "$f" ] || continue
      started=$((started + 1))
      # a file stays empty until its first run has finished (the header is written together with the first row)
      n=$(wc -l < "$f"); n=$((n > 0 ? n - 1 : 0))
      printf '%s: %s runs\n' "$(basename "$f")" "$n"
    done
    echo "tasks started: $started of $(grep '^SHARDS=' "$WORK/runs/$TAG/config.sh" | cut -d= -f2) (the others wait in the queue)"
    total=$( . "$WORK/runs/$TAG/config.sh"; WORK="$WORK" REPO="$REPO" SETS="$SETS" SEEDS="$SEEDS" LIMIT="$LIMIT" python3 -I -c "
import os, sys
sys.path.insert(0, os.environ['REPO'] + '/scripts')
import benchmark_sets as b
lim = int(os.environ.get('LIMIT') or 0)
n = sum(min(len(b.instance_list(os.environ['WORK'] + '/instances', s)), lim or 10**9) for s in os.environ['SETS'].split())
print(n * len(os.environ['SEEDS'].split()))" 2>/dev/null || echo '?' )
    echo "runs finished: $(cat "$WORK/runs/$TAG"/results/shard*.csv 2>/dev/null | grep -vc '^set,instance') of $total"
    ;;
  collect)
    TAG="${2:-${TAG:-$(latest_run)}}"
    OUT="$WORK/runs/$TAG/results-$TAG.csv"
    first=1
    : > "$OUT"
    for f in "$WORK/runs/$TAG"/results/shard*.csv; do
      if [ "$first" = 1 ]; then cat "$f" >> "$OUT"; first=0; else tail -n +2 "$f" >> "$OUT"; fi
    done
    echo "$OUT: $(($(wc -l < "$OUT") - 1)) runs"
    python3 -I "$REPO/scripts/benchmark_sets.py" summary "$OUT" --detail | tee "$WORK/runs/$TAG/summary-$TAG.md"
    if [ -n "${REF:-}" ]; then
      echo; python3 -I "$REPO/scripts/benchmark_sets.py" compare "$REF" "$OUT" --checkpoint "${REF_AT:-50}" | tee -a "$WORK/runs/$TAG/summary-$TAG.md"
    fi
    ;;
  *) echo "usage: submit.sh smoke|full|status|collect"; exit 2 ;;
esac
