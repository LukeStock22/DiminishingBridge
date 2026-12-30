#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
export NEXT_DIR="${NEXT_DIR:-$PWD/experiments/next-v1}"
mkdir -p "$NEXT_DIR"
pids=()
for task in habits forecasts six strategic; do
 if [ -f "$NEXT_DIR/$task-report.json" ]; then continue; fi
 if [ -s "$NEXT_DIR/$task.pid" ] && kill -0 "$(cat "$NEXT_DIR/$task.pid")" 2>/dev/null; then continue; fi
 nice -n 15 node scripts/next-studies.js "$task" >>"$NEXT_DIR/$task.log" 2>&1 &
 pids+=("$!")
done
failed=0
for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
exit "$failed"
