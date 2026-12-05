#!/usr/bin/env bash
# Criterion 7: siteMeta reports mail and analytics off; summariesEnabled
# follows writerOutsideSettings and summarizeProviders.
set -uo pipefail
. acceptance/site-sources/lib.sh
writer_test "mail and analytics" 1
behaviour "mail and analytics" 1
echo "PASS: queries.test.ts -t \"mail and analytics\" passes; siteMeta has mail and all three analytics off, and summariesEnabled is false only with writerOutsideSettings false and no summarizeProviders (false, true, true, true)"
