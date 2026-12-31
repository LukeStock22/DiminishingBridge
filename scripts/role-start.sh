#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
export ROLE_DIR="${ROLE_DIR:-$PWD/experiments/role-v1}"
mkdir -p "$ROLE_DIR"
if [ "$#" -eq 0 ]; then set -- fit points context fresh0 fresh1 fresh2 fresh3 fresh4 fresh5 must; fi
pids=()
for k in "$@"; do
 case "$k" in fit|points|context|must|fresh[0-5]) ;; *) exit 1 ;; esac
 if [ "$k" = must ] && [ ! -f "$ROLE_DIR/context-report.json" ]; then continue; fi
 file="$ROLE_DIR/$k"
 if [ -f "$file-report.json" ] || [ -f "$file.stopped" ]; then continue; fi
 if [ -s "$file.pid" ] && kill -0 "$(cat "$file.pid")" 2>/dev/null; then continue; fi
 nice -n 10 node scripts/role-run.js "$k" >>"$file.log" 2>&1 &
 pid=$!
 if [ "$k" = fit ]; then wait "$pid"; else pids+=("$pid"); fi
done
failed=0
for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
exit "$failed"
