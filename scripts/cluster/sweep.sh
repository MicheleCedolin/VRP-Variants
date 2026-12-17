#!/bin/bash
# One task of the Grid Engine array job of scripts/cluster/submit.sh: shard (SGE_TASK_ID-1) of SGE_TASK_LAST shards of
# the benchmark sweep. The settings are read from $WORK/runs/$TAG/config.sh (written by submit.sh), so that the
# command line of qsub stays simple. A task that is started again continues where it stopped (finished runs are in its CSV).
#$ -S /bin/bash
#$ -cwd
#$ -j y
#$ -N vrpsweep
set -uo pipefail
: "${TAG:?TAG is set by submit.sh (qsub -v TAG=...)}"
: "${SGE_TASK_ID:?this script is one task of an array job: use scripts/cluster/submit.sh}"
# the script is copied by qsub, so the repository path comes from the configuration
# shellcheck disable=SC1090
TIMEOUT=""; CHECKPOINTS=""  # runs started before the checkpoints existed have no such line in their configuration
. "${WORK:?WORK is set by submit.sh (qsub -v WORK=...)}/runs/$TAG/config.sh"
if [ -f "$CONDA_BASE/etc/profile.d/conda.sh" ]; then
  set +u; . "$CONDA_BASE/etc/profile.d/conda.sh"; conda activate "$CONDA_ENV"; set -u
fi
I=$((SGE_TASK_ID - 1))
N="${SGE_TASK_LAST:?}"
OUT="$WORK/runs/$TAG/results"
mkdir -p "$OUT"
echo "task $SGE_TASK_ID of $N on $(hostname) at $(date -u +%FT%TZ): sets [$SETS] seeds [$SEEDS] $IPC iterations per customer ${CHECKPOINTS:+(checkpoints $CHECKPOINTS) }${LIMIT:+limit $LIMIT}"
# shellcheck disable=SC2086
python3 -I "$REPO/scripts/benchmark_sets.py" run --instances "$WORK/instances" --native "$WORK/native/native_solve" \
  --sets $SETS --seeds $SEEDS --iters-per-customer "$IPC" ${CHECKPOINTS:+--checkpoints-per-customer $CHECKPOINTS} ${TIMEOUT:+--timeout $TIMEOUT} \
  --shard "$I/$N" --jobs 1 ${LIMIT:+--limit $LIMIT} --out "$OUT/shard$I.csv"
RC=$?
echo "task $SGE_TASK_ID finished at $(date -u +%FT%TZ) (exit status $RC)"
exit $RC
