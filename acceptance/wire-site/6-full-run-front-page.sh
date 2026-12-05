#!/usr/bin/env bash
# Criterion 6: fullRun fetches / and fullRunProblem names a placeholder.
set -uo pipefail
. acceptance/wire-site/lib.sh
behaviour "the full run sees the front page" 1
writer_test scripts/local-full-run.test.ts "" 3
if ! grep -qi 'placeholder' scripts/local-full-run.test.ts; then
  echo "FAIL: scripts/local-full-run.test.ts has no test that gives fullRunProblem a placeholder" >&2
  exit 1
fi
echo "PASS: fullRun over a launcher whose pipeline finishes its run but whose site serves the placeholder gets a fullRunProblem naming the placeholder; scripts/local-full-run.test.ts passes with a placeholder test"
