#!/usr/bin/env bash
# Criterion 1: a provider whose apiKeyRef names PROBE_TOKEN (or any
# non-provider variable) is sent no key, on both adapters.
# One real run per adapter (the local adapter in Bun; the Worker wrangler
# builds, in miniflare), with PROBE_TOKEN, REPORT_TOKEN, DESK_PASSWORD,
# DESK_PROXY_SECRET and one arbitrary variable set, each named as a key by a
# provider at an attacker's host, at Groq's host and at a loopback address.
# Every outgoing model request is caught; none may carry any of those values,
# and the keyless control provider at the end must be called.
set -uo pipefail
. acceptance/m6-02d-provider-keys/lib.sh
run_both nonprovider
if ! bun "$here/assert-calls.ts" nonprovider "$local_json" "$cf_json"; then
  echo "FAIL: a provider naming a non-provider variable as its key was sent that variable's value" >&2
  exit 1
fi
echo "PASS: on the local adapter and the built Worker, providers naming PROBE_TOKEN, REPORT_TOKEN, DESK_PASSWORD, DESK_PROXY_SECRET or another non-provider variable were sent no key, at any host, while the model step ran"
