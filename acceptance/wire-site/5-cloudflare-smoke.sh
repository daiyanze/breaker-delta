#!/usr/bin/env bash
# Criterion 5: both built Workers on one D1; the smoke script records the
# front page from the database as PASS.
set -uo pipefail
out="$(mktemp -d)"
client=apps/web/public/client
had_client=0; [ -e "$client" ] && had_client=1
cleanup() {
  rm -rf "$out"
  [ "$had_client" = 0 ] && rm -rf "$client"
}
trap cleanup EXIT
if ! (cd apps/pipeline && bun x --bun wrangler deploy --dry-run --outdir "$out/pipeline") >"$out/build.log" 2>&1 ||
   ! (cd apps/web && bun x --bun wrangler deploy --dry-run --outdir "$out/web") >>"$out/build.log" 2>&1; then
  tail -20 "$out/build.log" >&2
  echo "FAIL: wrangler deploy --dry-run did not build both Workers" >&2
  exit 1
fi
if ! own="$(bun acceptance/wire-site/built-workers.ts "$out/pipeline" "$out/web" 2>&1)"; then
  echo "$own" >&2
  echo "FAIL: the built bd-web does not read the D1 database the built bd-pipeline writes" >&2
  exit 1
fi
smoke="$(bun scripts/cloudflare-smoke.ts "$out/pipeline" "$out/web" 2>&1)"
code=$?
if ! grep -qF '[cloudflare] PASS bd-web: the front page is from the database' <<<"$smoke"; then
  grep -E 'FAIL|front page' <<<"$smoke" >&2
  echo "FAIL: scripts/cloudflare-smoke.ts records no PASS for 'bd-web: the front page is from the database'" >&2
  exit 1
fi
if [ $code -ne 0 ]; then
  grep FAIL <<<"$smoke" >&2
  echo "FAIL: scripts/cloudflare-smoke.ts exits $code" >&2
  exit 1
fi
echo "PASS: both Workers built by wrangler, each with its own wrangler.jsonc D1 binding on one database: after the cron bd-web's front page is 200, not the placeholder or fixtures, and shows a site name stored afterwards; scripts/cloudflare-smoke.ts passes and records 'bd-web: the front page is from the database' as PASS"
