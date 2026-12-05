#!/usr/bin/env bash
# Criterion 4: the Worker reads its DB binding.
set -uo pipefail
. acceptance/wire-site/lib.sh
behaviour "the database on the Worker" 1
writer_test apps/web/src/cloudflare/worker.test.ts "the database" 1
echo "PASS: bd-web's fetch with a migrated D1 bound as DB makes the page (not the placeholder) from statements sent to it, every one a SELECT; with no DB the placeholder; with READ_SOURCE=fixtures no statement is sent; worker.test.ts -t \"the database\" passes"
