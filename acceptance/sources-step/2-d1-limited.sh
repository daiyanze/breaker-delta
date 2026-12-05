#!/usr/bin/env bash
# Criterion 2: the same behaviours hold over d1Limited (<= 100 bound values) with 60 groups.
set -uo pipefail
file=apps/pipeline/test/sources.test.ts
if [ ! -f "$file" ]; then echo "FAIL: $file does not exist" >&2; exit 1; fi
if ! grep -q "d1Limited" "$file"; then echo "FAIL: $file does not run over d1Limited" >&2; exit 1; fi
if ! out="$(bun test "$file" 2>&1)"; then echo "$out" | tail -30 >&2; echo "FAIL: bun test $file" >&2; exit 1; fi
if ! beh="$(bun test ./acceptance/sources-step/sync-sources.behaviour.ts -t "d1Limited, 60 groups" 2>&1)"; then echo "$beh" | tail -40 >&2; echo "FAIL: syncSources behaviour over d1Limited with 60 groups" >&2; exit 1; fi
if ! grep -Eq '^ *9 pass' <<<"$beh"; then echo "$beh" | tail -20 >&2; echo "FAIL: expected 9 behaviour tests to pass" >&2; exit 1; fi
echo "PASS: $file uses d1Limited and passes; all 9 syncSources behaviours hold over d1Limited (<=100 bound values) with a 60-group list"
