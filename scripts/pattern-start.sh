#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
export PATTERN_DIR="${PATTERN_DIR:-$PWD/experiments/patterns-v1}"
mkdir -p "$PATTERN_DIR"
if [ "$#" = 0 ]; then set -- residual context transfer headsUp guided browser; fi
for task in "$@"; do
 case "$task" in
 residual|context|transfer|headsUp|guided|browser) ;;
 *) echo "Unknown study $task"; exit 1 ;;
 esac
 if [ -f "$PATTERN_DIR/$task-report.json" ]; then continue; fi
 if [ -s "$PATTERN_DIR/$task.pid" ] && kill -0 "$(cat "$PATTERN_DIR/$task.pid")" 2>/dev/null; then continue; fi
 nice -n 8 node scripts/pattern-run.js "$task" >>"$PATTERN_DIR/$task.log" 2>&1 &
done
wait
