#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
export CONFIRM_DIR="${CONFIRM_DIR:-$PWD/experiments/confirm-v1}"
mkdir -p "$CONFIRM_DIR"
if [ "$#" -eq 0 ]; then set -- odds0 odds1 odds2 odds3 odds4 odds5 heads calls actions; fi
pids=()
for task in "$@"; do
 case "$task" in odds[0-5]|heads|calls|actions) ;; *) exit 1 ;; esac
 if [ -f "$CONFIRM_DIR/$task-report.json" ] || [ -f "$CONFIRM_DIR/$task.stopped" ]; then continue; fi
 if [ -s "$CONFIRM_DIR/$task.pid" ] && kill -0 "$(cat "$CONFIRM_DIR/$task.pid")" 2>/dev/null; then continue; fi
 nice -n 10 node scripts/confirm-run.js "$task" >>"$CONFIRM_DIR/$task.log" 2>&1 &
 pids+=("$!")
done
failed=0
for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
node scripts/confirm-run.js status
exit "$failed"
