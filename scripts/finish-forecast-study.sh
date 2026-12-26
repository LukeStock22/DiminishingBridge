#!/bin/sh
# Re-run alongside resumed shards. Workers publish files by atomic rename.
set -eu
for group in fit check wide confirm; do
  case $group in
    fit|check) n=4096 ;;
    wide) n=2000 ;;
    confirm) n=1024 ;;
  esac
  while [ ! -d "experiments/odds-$group" ] || [ "$(find "experiments/odds-$group" -name '*.json' | wc -l)" -lt "$n" ]; do
    sleep 15
  done
  node scripts/score-forecasts.js "$group" >"experiments/odds-$group.log"
done
