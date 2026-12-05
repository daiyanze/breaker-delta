#!/usr/bin/env bash
# Criterion 3: a database that cannot be read.
set -uo pipefail
. acceptance/wire-site/lib.sh
behaviour "cannot be read" 6
writer_test apps/web/src/local/server.test.ts "cannot be read" 1
if ! grep -q 'no code' apps/web/src/cloudflare/worker.test.ts; then
  echo "FAIL: worker.test.ts has no case for a DB whose every call rejects (Error no code)" >&2
  exit 1
fi
echo "PASS: over no tables, refused settings, not a database and a directory, / and /zh/nope are a plain no-store 500 with no SQL, path or stack and one log line (SQLITE_ERROR, ZodError no code, SQLITE_NOTADB, SQLITE_CANTOPEN); /health 200, /nope /favicon.ico /robots.txt 404 with no log and the file unopened; fixtures unaffected; a replaced file heals with no restart; a route's TypeError is thrown on; the Worker over a rejecting DB logs Error no code; server.test.ts -t \"cannot be read\" passes"
