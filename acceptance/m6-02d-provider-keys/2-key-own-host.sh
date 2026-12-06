#!/usr/bin/env bash
# Criterion 2: a provider key is not sent to a baseUrl outside its
# provider's host. One real run per adapter: GROQ_API_KEY, GEMINI_API_KEY and
# CF_AI_TOKEN named by providers at an attacker's host, a look-alike host,
# a userinfo URL, plain http, another provider's host and a loopback
# address: each request must carry no key. The Groq key at
# https://api.groq.com, its own host, must still be sent.
# Criterion 3 is folded in, since on its own it passes before the work: a
# second run per adapter with the default chains (ADR 0023: Groq, Gemini)
# and GROQ_API_KEY and GEMINI_API_KEY in the environment (local) or as
# Worker secrets must send each key to its own host and call nothing else.
set -uo pipefail
. acceptance/m6-02d-provider-keys/lib.sh
run_both foreignhost
if ! bun "$here/assert-calls.ts" foreignhost "$local_json" "$cf_json"; then
  echo "FAIL: a provider key was sent to a host that is not its provider's" >&2
  exit 1
fi
run_both defaults
if ! bun "$here/assert-calls.ts" defaults "$local_json" "$cf_json"; then
  echo "FAIL: the default chains no longer send their keys to Groq and Gemini" >&2
  exit 1
fi
echo "PASS: on the local adapter and the built Worker, GROQ_API_KEY, GEMINI_API_KEY and CF_AI_TOKEN went to no host but their own provider's (attacker, look-alike, userinfo, plain http, other provider, loopback all keyless), the Groq key still reached https://api.groq.com, and the default chains sent GROQ_API_KEY to api.groq.com and GEMINI_API_KEY to generativelanguage.googleapis.com and called nothing else"
