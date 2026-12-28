#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
export OBSERVED_DIR="${OBSERVED_DIR:-$PWD/experiments/observed-v1}"
mkdir -p "$OBSERVED_DIR"
for task in "$@"; do
 case "$task" in
 groups|bids|hidden|behavior|strategy|value|blend|deep) ;;
 *) echo "Unknown study $task"; exit 1 ;;
 esac
 if [ -f "$OBSERVED_DIR/$task-report.json" ]; then continue; fi
 if [ -s "$OBSERVED_DIR/$task.pid" ] && kill -0 "$(cat "$OBSERVED_DIR/$task.pid")" 2>/dev/null; then continue; fi
 nice -n 8 node scripts/observed-run.js "$task" >>"$OBSERVED_DIR/$task.log" 2>&1 &
done
wait
