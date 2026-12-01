#!/bin/sh
# cfbuild.sh <entry>...: wrangler dry-run bundles into out/cf, with no account in reach.
set -eu
cd "$(dirname "$0")"
for e in "$@"; do
  out=$(env -i PATH="$PATH" HOME="$PWD/out/home" WRANGLER_SEND_METRICS=false CI=1 node_modules/.bin/wrangler deploy "out/gen/$e.cf.ts" -c wrangler.jsonc --dry-run --minify --outdir "out/cf/$e" 2>&1) || { echo "$e FAILED: $out"; continue; }
  echo "$e $(echo "$out" | grep 'Total Upload')"
done
