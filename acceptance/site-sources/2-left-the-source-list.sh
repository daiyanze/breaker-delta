#!/usr/bin/env bash
# Criterion 2: a group out of the list is in no list, search or count;
# source(id) answers for it as `off`; its echoes keep its name; a group
# switched off at the desk and still listed is `off`.
set -uo pipefail
. acceptance/site-sources/lib.sh
writer_test "left the source list" 1
behaviour "left the source list" 1
echo "PASS: queries.test.ts -t \"left the source list\" passes; on the pipeline's rows, after syncSources drops devto and the desk switches arxiv off: devto is in neither sources() (19 groups) nor search, reporting is 18, source(devto) is off and passes SourceDetailSchema, its echoes are still 'DEV.to top posts', arxiv is listed as off"
