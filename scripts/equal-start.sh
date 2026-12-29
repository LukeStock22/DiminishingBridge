#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
export EQUAL_DIR="${EQUAL_DIR:-$PWD/experiments/equal-v1}"
mkdir -p "$EQUAL_DIR"
if [ "$#" = 0 ]; then set -- residual context value bids; fi
for task in "$@"; do
 case "$task" in
 residual|context|value|bids) ;;
 *) echo "Unknown study $task"; exit 1 ;;
 esac
 if [ -f "$EQUAL_DIR/$task-report.json" ]; then continue; fi
 if [ -s "$EQUAL_DIR/$task.pid" ] && kill -0 "$(cat "$EQUAL_DIR/$task.pid")" 2>/dev/null; then continue; fi
 nice -n 8 node scripts/equal-data.js "$task" >>"$EQUAL_DIR/$task.log" 2>&1 &
done
wait
