#!/usr/bin/env bash
# Criterion 1: `git grep -n 'SiteFacts' -- apps/web` prints nothing.
set -uo pipefail
out="$(git grep -n 'SiteFacts' -- apps/web)"
if [ -n "$out" ]; then
  echo "$out" | head -20 >&2
  echo "FAIL: git grep -n 'SiteFacts' -- apps/web prints $(wc -l <<<"$out" | tr -d ' ') lines" >&2
  exit 1
fi
echo "PASS: git grep -n 'SiteFacts' -- apps/web prints nothing"
