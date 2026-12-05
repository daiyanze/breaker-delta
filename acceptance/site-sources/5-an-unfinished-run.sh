#!/usr/bin/env bash
# Criterion 5: with a run still running (and, second case, failed) after
# syncSources added, dropped and renamed groups, the list shows at once and
# every measurement stays the last finished run's; the new name shows in
# every edition, echoes() and clippings; the dropped group's echoes keep its name.
set -uo pipefail
. acceptance/site-sources/lib.sh
writer_test "an unfinished run" 2
behaviour "an unfinished run" 2
echo "PASS: queries.test.ts -t \"an unfinished run\" passes; with a running and with a failed run that synced the list and scanned: the added group is not_scanned, hackernews has its new name, lobsters is gone, lastSlot and all other counts and states are unchanged, edition(), the 0500 edition, echoes() and every topic are as before but for hackernews' groupName, lobsters' echoes keep 'Lobsters hottest'"
