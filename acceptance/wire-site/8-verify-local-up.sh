#!/usr/bin/env bash
# Criterion 8: verify-local `up` without --fixtures shows the run.
set -uo pipefail
VL="bun scripts/verify-local.ts"
if [ -e .verify/current.json ]; then
  echo "FAIL: a verify-local instance is already running (.verify/current.json); run 'down' first" >&2
  exit 1
fi
had_verify=0; [ -d .verify ] && had_verify=1
run_dir=""
cleanup() {
  $VL down >/dev/null 2>&1
  [ -n "$run_dir" ] && rm -rf "$run_dir"
  [ "$had_verify" = 0 ] && rm -rf .verify
}
trap cleanup EXIT
fail() { echo "FAIL: $*" >&2; exit 1; }

up="$($VL up 2>&1)" || { echo "$up" | tail -20 >&2; fail "verify-local up"; }
run_dir="$(bun -e 'console.log(JSON.parse(await Bun.file(".verify/current.json").text()).runDir)')"
pipeline="$(bun -e 'console.log(JSON.parse(await Bun.file(".verify/current.json").text()).pipelineUrl)')"

status=""
for _ in $(seq 1 90); do
  status="$(curl -s "$pipeline/health" | bun -e 'const h = JSON.parse(await Bun.stdin.text() || "{}"); console.log(h.lastRun?.status ?? "")' 2>/dev/null)"
  [ -n "$status" ] && [ "$status" != "running" ] && break
  sleep 1
done
[ "$status" = "done" ] || fail "the first run did not finish (status '${status}')"

front="$($VL get / 2>&1)" || fail "verify-local get /: $front"
head="$(head -1 <<<"$front")"
[[ "$head" == 200* ]] || fail "get / answered: $head"
file="$(sed -n 's/^saved //p' <<<"$front" | head -1)"
[ -f "$file" ] || fail "get / saved no file"
count="$(grep -c '2.0 scaffold' "$file")"
[ "$count" = 0 ] || fail "get /'s saved file holds '2.0 scaffold' ($count)"
grep -q '<html' "$file" || fail "get /'s saved file is not a page"
# Invariant 6: `get` prints no page of an instance that reads real-shaped data.
if grep -qiE '<html|<body|<main' <<<"$front"; then fail "get / printed the page"; fi

nope="$($VL get /topic/nope 2>&1)" || fail "verify-local get /topic/nope: $nope"
[[ "$(head -1 <<<"$nope")" == 404* ]] || fail "get /topic/nope answered: $(head -1 <<<"$nope")"
nfile="$(sed -n 's/^saved //p' <<<"$nope" | head -1)"
grep -qx 'not found' "$nfile" || fail "get /topic/nope's saved body is not 'not found': $(head -c 200 "$nfile")"
echo "PASS: verify-local up (no --fixtures): after the first run get / is 200, prints no page, and its saved page has 0 '2.0 scaffold'; get /topic/nope is 404 'not found'"
