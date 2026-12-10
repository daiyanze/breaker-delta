# Shared by the checks: build bd-pipeline as wrangler deploys it, then run
# one scenario of keys-harness.ts on the local adapter and on the built
# Worker in miniflare. Sets $local_json and $cf_json, or exits 1.
# Usage (sourced): run_both <scenario>; the Worker is built once per check.
here=acceptance/m6-02d-provider-keys
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

run_both() {
  local scenario="$1"
  if [ ! -d "$work/pipeline" ] && ! (cd apps/pipeline && bun x --bun wrangler deploy --dry-run --outdir "$work/pipeline") >"$work/build.log" 2>&1; then
    tail -20 "$work/build.log" >&2
    echo "FAIL: wrangler deploy --dry-run did not build bd-pipeline" >&2
    exit 1
  fi
  if ! bun "$here/keys-harness.ts" local "$scenario" >"$work/local.out" 2>"$work/local.err"; then
    tail -20 "$work/local.err" >&2
    echo "FAIL: the run on the local adapter did not finish" >&2
    exit 1
  fi
  if ! bun "$here/keys-harness.ts" cloudflare "$scenario" "$work/pipeline" >"$work/cf.out" 2>"$work/cf.err"; then
    tail -20 "$work/cf.err" >&2
    echo "FAIL: the run on the Cloudflare adapter did not finish" >&2
    exit 1
  fi
  local_json="$(tail -1 "$work/local.out")"
  cf_json="$(tail -1 "$work/cf.out")"
}
