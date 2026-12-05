#!/usr/bin/env bash
# Criterion 1: the launcher's site reads the pipeline's file after the first run.
set -uo pipefail
. acceptance/wire-site/lib.sh
behaviour "the launcher's site reads the content database" 1
writer_test scripts/local-site.test.ts "" 1
echo "PASS: apps/local/start.ts on a migrated database (day zone, fixture sources, fake model): after the first run / is 200 with no scaffold and no fixture note in en, zh or ja, links exactly the up topics (each 200), the contract checks pass on the file, sources() holds the 20 listed groups, classifiedsShown 2 gives 3 boxes and siteName reaches <title>; scripts/local-site.test.ts passes"
