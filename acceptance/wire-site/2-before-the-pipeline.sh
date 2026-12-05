#!/usr/bin/env bash
# Criterion 2: before the pipeline's first run.
set -uo pipefail
. acceptance/wire-site/lib.sh
behaviour "before the pipeline" 3
writer_test apps/web/src/local/server.test.ts "before the pipeline" 1
echo "PASS: startSite({ dataDir }) serves the placeholder with no file and leaves the folder empty, the fresh page with no fixture note in en/zh/ja on an empty migrated file, releases the file on stop(), and fixtures with the note in each language under READ_SOURCE=fixtures; server.test.ts -t \"before the pipeline\" passes"
