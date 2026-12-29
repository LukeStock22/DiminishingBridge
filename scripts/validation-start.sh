#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
export VALIDATION_DIR="${VALIDATION_DIR:-$PWD/experiments/validation-v1}"
mkdir -p "$VALIDATION_DIR"
pids=()
for task in bidCheck oddsCheck replies correction; do
 if [ -f "$VALIDATION_DIR/$task-report.json" ]; then continue; fi
 if [ -s "$VALIDATION_DIR/$task.pid" ] && kill -0 "$(cat "$VALIDATION_DIR/$task.pid")" 2>/dev/null; then continue; fi
 nice -n 8 node scripts/validate-models.js "$task" >>"$VALIDATION_DIR/$task.log" 2>&1 &
 pids+=("$!")
done
failed=0
for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
if [ "$failed" = 1 ]; then echo 'Check individual logs and resume'; exit 1; fi
for task in bidCheck oddsCheck replies correction; do
 [ -f "$VALIDATION_DIR/$task-report.json" ] || exit 0
done
if [ ! -f "$VALIDATION_DIR/combined-report.json" ]; then
 nice -n 8 node scripts/validate-models.js combined >>"$VALIDATION_DIR/combined.log" 2>&1
fi
