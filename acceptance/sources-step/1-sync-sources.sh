#!/usr/bin/env bash
# Criterion 1: the writer's sources.test.ts passes, and an independent behaviour
# test of syncSources and the sources step (written from ADR 0021) passes.
set -uo pipefail
file=apps/pipeline/test/sources.test.ts
if [ ! -f "$file" ]; then echo "FAIL: $file does not exist" >&2; exit 1; fi
if ! out="$(bun test "$file" 2>&1)"; then echo "$out" | tail -30 >&2; echo "FAIL: bun test $file" >&2; exit 1; fi
pass="$(grep -Eo '^ *[0-9]+ pass' <<<"$out" | grep -Eo '[0-9]+' | tail -1)"
if [ -z "$pass" ] || [ "$pass" -lt 10 ]; then echo "FAIL: $file runs only ${pass:-0} tests; the criterion lists ten behaviours" >&2; exit 1; fi
if ! beh="$(bun test ./acceptance/sources-step/sync-sources.behaviour.ts -t "launch list" 2>&1)"; then echo "$beh" | tail -40 >&2; echo "FAIL: syncSources behaviour on LAUNCH_GROUPS" >&2; exit 1; fi
if ! grep -Eq '^ *9 pass' <<<"$beh"; then echo "$beh" | tail -20 >&2; echo "FAIL: expected 9 behaviour tests to pass" >&2; exit 1; fi
echo "PASS: $file passes ($pass tests) and syncSources/sourcesStep meet all 9 behaviours on LAUNCH_GROUPS (writes, desk edits kept, concurrent, no-op, diff-only, delist/relist, layer 3 untouched, failed write rolls back and fails the run before scan)"
