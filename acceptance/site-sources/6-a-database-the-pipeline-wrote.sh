#!/usr/bin/env bash
# Criterion 6: the seeded contract test probes the 20 ids of LAUNCH_GROUPS,
# and a new test "the list as the step wrote it" finds the list's facts in
# sources() and source(id).
set -uo pipefail
. acceptance/site-sources/lib.sh
if ! grep -q 'LAUNCH_GROUPS' "$QT"; then echo "FAIL: $QT does not use LAUNCH_GROUPS" >&2; exit 1; fi
if grep -q 'SITE.sources' "$QT"; then echo "FAIL: $QT still uses SITE.sources" >&2; exit 1; fi
writer_test "the list as the step wrote it" 1
writer_test "a database the pipeline wrote" 2
behaviour "a database the pipeline wrote" 2
echo "PASS: queries.test.ts -t \"a database the pipeline wrote\" (with \"the list as the step wrote it\") passes and probes LAUNCH_GROUPS; on the seeded rows every contract check passes with the 20 LAUNCH_GROUPS ids, and sources() and source(id) give each listed group's name, category, role, en/zh/ja description and member names"
