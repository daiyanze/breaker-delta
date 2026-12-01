#!/bin/sh
# Sizes: compiled executables, and the Worker upload as wrangler counts it. No account: HOME is
# an empty folder, no Cloudflare variable is passed, and every deploy is --dry-run.
set -eu
cd "$(dirname "$0")"
mkdir -p out/home out/exe out/cf
echo "== compiled executable (bytes, gzip -9 bytes)"
for e in none-none-ttf resvg-none-ttf satori32-none-ttf satori32-latin-ttf satori32-zh3755-ttf satori32-zh7946-ttf satori-none-ttf satori-latin-ttf satori-latin-woff2 satori-zh3755-ttf satori-zh3755-woff2 satori-zh7946-ttf satori-zh7946-woff2; do
  bun build "out/gen/$e.bun.ts" --compile --minify --outfile "out/exe/$e" >/dev/null 2>&1
  echo "$e $(wc -c <"out/exe/$e") $(gzip -9 -c "out/exe/$e" | wc -c)"
done
bun build native.ts --compile --minify --outfile out/exe/native >/dev/null 2>&1
echo "native+fonts $(wc -c <out/exe/native) $(gzip -9 -c out/exe/native | wc -c)"
echo "== worker upload (wrangler deploy --dry-run --minify)"
for e in none-none-ttf resvg-none-ttf satori32-none-ttf satori32-latin-ttf satori32-zh3755-ttf satori32-zh7946-ttf satori-none-ttf satori-latin-ttf satori-latin-woff2 satori-zh3755-ttf satori-zh3755-woff2 satori-zh7946-ttf satori-zh7946-woff2 satorihb-none-ttf satorihb-latin-woff2 satorihb-zh3755-woff2 satorihb-zh7946-woff2 resvg-all-ttf resvg-all-woff2 satorihb-all-ttf satorihb-all-woff2 satori32-all-ttf; do
  out=$(env -i PATH="$PATH" HOME="$PWD/out/home" WRANGLER_SEND_METRICS=false CI=1 node_modules/.bin/wrangler deploy "out/gen/$e.cf.ts" -c wrangler.jsonc --dry-run --minify --outdir "out/cf/$e" 2>&1) || { echo "$e FAILED: $out"; continue; }
  echo "$e $(echo "$out" | grep 'Total Upload')"
done
