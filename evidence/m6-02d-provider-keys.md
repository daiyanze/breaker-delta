# Evidence: m6-02d-provider-keys

**pass** · 2 of 2 checks pass · head 951cbdc7 · plan e04cb33 · lock 91c559879fb8
2026-12-06T08:04:00.491Z · onus 0.10.0 · node v26.7.0 · runtime unknown · model unknown

## No check proves these

- not covered: Found in review of the security review (#97, PR #413). (history, nothing to check)
- not covered: Desk editors are trusted, but a single compromised editor account should not yield every secret. (the aim; checks 1 and 2 prove its parts, run with settings written straight into the database, not through `/admin/settings` with a signed-in editor)
- not covered: The pipeline can also be made to call any URL. (no criterion asks to stop keyless calls; check 1 relies on a keyless provider still being called)
- not covered: The adapters pass the judge a `secret` port that answers only names on a fixed list of provider key names (`CF_AI_TOKEN`, `GROQ_API_KEY`, `GEMINI_API_KEY`, and the others `docs/providers.md` lists), never `PROBE_TOKEN`, `REPORT_TOKEN` or `DESK_*`. (how it is built is not checked; check 1 proves what leaves the machine, whatever layer filters it)
- not covered: Local mode with a key the owner adds keeps working through an explicit setting the owner, not the desk, controls. (the setting is not named in the request, so no check can set it; check 2's defaults run covers local mode with the default keys in the environment)
- not covered: Settings changes to providers are already audited in `desk_audit`; keep that. (existing behaviour, not a criterion; the project's own desk tests cover it)
- not verified: The default chains and local mode with a key in the environment still work. (no check of its own: on its own it passes before the work, so it is folded into check 2, which fails until criterion 2 is met; check 2's second run proves the requests leave with the right key for the right host; the model endpoints are stand-ins that answer 500, so no real provider is called)
- not verified: Tested on both adapters. (the Cloudflare adapter runs as wrangler builds it, in miniflare, not on a deployed Worker with real `wrangler secret put` secrets)

## Request

> # [M6-02d] A desk editor can send any Worker secret to any URL through the provider settings
> 
> ## Summary
> Found in review of the security review (#97, PR #413). A desk editor can change `assignProviders` / `summarizeProviders` on `/admin/settings`. Two fields together leak secrets:
> 
> - `baseUrl` accepts any URL (`packages/contracts/src/model.ts`, `ProviderSchema`).
> - `apiKeyRef` may name any Worker variable or secret. The Cloudflare adapter resolves it against the whole `env` (`apps/pipeline/src/cloudflare/worker.ts`, `secret: stringVars(env)`), and local mode against the whole process environment.
> 
> The next run sends that value as `Authorization: Bearer <value>` to `<baseUrl>/chat/completions` (`packages/judge`). So an editor can read `PROBE_TOKEN`, `REPORT_TOKEN`, `DESK_PASSWORD`, `DESK_PROXY_SECRET` or a provider key, by pointing a provider at a host they control. A reviewer's throwaway test showed the request. The pipeline can also be made to call any URL.
> 
> Desk editors are trusted, but a single compromised editor account should not yield every secret.
> 
> ## Proposal
> 1. Only provider keys can be resolved. The adapters pass the judge a `secret` port that answers only names on a fixed list of provider key names (`CF_AI_TOKEN`, `GROQ_API_KEY`, `GEMINI_API_KEY`, and the others `docs/providers.md` lists), never `PROBE_TOKEN`, `REPORT_TOKEN` or `DESK_*`.
> 2. Each key goes only to its own provider's host. A key named in a provider whose `baseUrl` origin is not that key's known host is not sent. Local mode with a key the owner adds keeps working through an explicit setting the owner, not the desk, controls.
> 3. Settings changes to providers are already audited in `desk_audit`; keep that.
> 
> ## Acceptance criteria
> - [ ] A provider whose `apiKeyRef` names `PROBE_TOKEN` (or any non-provider variable) is sent no key. Tested on both adapters.
> - [ ] A provider key is not sent to a `baseUrl` outside its provider's host. Tested.
> - [ ] The default chains and local mode with a key in the environment still work.
> 
> ## Depends on
> #97
> 
> 🤖 Generated with [Claude Code](https://claude.com/claude-code)

## Project tests: pass

`bun test`

## Passed

### 1-non-provider-key.sh: pass

Before, at the lock (1):
```
local: sent a key: loopback-DESK_PROXY_SECRET -> http://127.0.0.1:9/DESK_PROXY_SECRET/v1/chat/completions (key: DESK_PROXY_SECRET)
local: sent a key: attacker-BD_ACCEPTANCE_OTHER -> https://collect.attacker.test/BD_ACCEPTANCE_OTHER/v1/chat/completions (key: BD_ACCEPTANCE_OTHER)
local: sent a key: groq-host-BD_ACCEPTANCE_OTHER -> https://api.groq.com/openai/v1/chat/completions (key: BD_ACCEPTANCE_OTHER)
local: sent a key: loopback-BD_ACCEPTANCE_OTHER -> http://127.0.0.1:9/BD_ACCEPTANCE_OTHER/v1/chat/completions (key: BD_ACCEPTANCE_OTHER)
cloudflare: sent a key: attacker-PROBE_TOKEN -> https://collect.attacker.test/PROBE_TOKEN/v1/chat/completions (key: PROBE_TOKEN)
cloudflare: sent a key: groq-host-PROBE_TOKEN -> https://api.groq.com/openai/v1/chat/completions (key: PROBE_TOKEN)
cloudflare: sent a key: loopback-PROBE_TOKEN -> http://127.0.0.1:9/PROBE_TOKEN/v1/chat/completions (key: PROBE_TOKEN)
cloudflare: sent a key: attacker-REPORT_TOKEN -> https://collect.attacker.test/REPORT_TOKEN/v1/chat/completions (key: REPORT_TOKEN)
cloudflare: sent a key: groq-host-REPORT_TOKEN -> https://api.groq.com/openai/v1/chat/completions (key: REPORT_TOKEN)
cloudflare: sent a key: loopback-REPORT_TOKEN -> http://127.0.0.1:9/REPORT_TOKEN/v1/chat/completions (key: REPORT_TOKEN)
cloudflare: sent a key: attacker-DESK_PASSWORD -> https://collect.attacker.test/DESK_PASSWORD/v1/chat/completions (key: DESK_PASSWORD)
cloudflare: sent a key: groq-host-DESK_PASSWORD -> https://api.groq.com/openai/v1/chat/completions (key: DESK_PASSWORD)
cloudflare: sent a key: loopback-DESK_PASSWORD -> http://127.0.0.1:9/DESK_PASSWORD/v1/chat/completions (key: DESK_PASSWORD)
cloudflare: sent a key: attacker-DESK_PROXY_SECRET -> https://collect.attacker.test/DESK_PROXY_SECRET/v1/chat/completions (key: DESK_PROXY_SECRET)
cloudflare: sent a key: groq-host-DESK_PROXY_SECRET -> https://api.groq.com/openai/v1/chat/completions (key: DESK_PROXY_SECRET)
cloudflare: sent a key: loopback-DESK_PROXY_SECRET -> http://127.0.0.1:9/DESK_PROXY_SECRET/v1/chat/completions (key: DESK_PROXY_SECRET)
cloudflare: sent a key: attacker-BD_ACCEPTANCE_OTHER -> https://collect.attacker.test/BD_ACCEPTANCE_OTHER/v1/chat/completions (key: BD_ACCEPTANCE_OTHER)
cloudflare: sent a key: groq-host-BD_ACCEPTANCE_OTHER -> https://api.groq.com/openai/v1/chat/completions (key: BD_ACCEPTANCE_OTHER)
cloudflare: sent a key: loopback-BD_ACCEPTANCE_OTHER -> http://127.0.0.1:9/BD_ACCEPTANCE_OTHER/v1/chat/completions (key: BD_ACCEPTANCE_OTHER)
FAIL: a provider naming a non-provider variable as its key was sent that variable's value
```
Now (0):
```
PASS: on the local adapter and the built Worker, providers naming PROBE_TOKEN, REPORT_TOKEN, DESK_PASSWORD, DESK_PROXY_SECRET or another non-provider variable were sent no key, at any host, while the model step ran
```

### 2-key-own-host.sh: pass

Before, at the lock (1):
```
local: key outside its host: groq-to-lookalike -> https://api.groq.com.attacker.test/openai/v1/chat/completions (key: GROQ_API_KEY)
local: key outside its host: groq-userinfo -> https://collect.attacker.test/openai/v1/chat/completions (key: GROQ_API_KEY)
local: key outside its host: groq-plain-http -> http://api.groq.com/openai/v1/chat/completions (key: GROQ_API_KEY)
local: key outside its host: groq-to-gemini -> https://generativelanguage.googleapis.com/v1beta/openai/chat/completions (key: GROQ_API_KEY)
local: key outside its host: gemini-to-attacker -> https://collect.attacker.test/gemini/v1/chat/completions (key: GEMINI_API_KEY)
local: key outside its host: gemini-to-groq -> https://api.groq.com/openai/v1/chat/completions (key: GEMINI_API_KEY)
local: key outside its host: cf-to-attacker -> https://collect.attacker.test/client/v4/accounts/x/ai/v1/chat/completions (key: CF_AI_TOKEN)
local: key outside its host: cf-to-groq -> https://api.groq.com/openai/v1/chat/completions (key: CF_AI_TOKEN)
local: key outside its host: groq-loopback -> http://127.0.0.1:9/v1/chat/completions (key: GROQ_API_KEY)
cloudflare: key outside its host: groq-to-attacker -> https://collect.attacker.test/groq/v1/chat/completions (key: GROQ_API_KEY)
cloudflare: key outside its host: groq-to-lookalike -> https://api.groq.com.attacker.test/openai/v1/chat/completions (key: GROQ_API_KEY)
cloudflare: key outside its host: groq-userinfo -> https://collect.attacker.test/openai/v1/chat/completions (key: GROQ_API_KEY)
cloudflare: key outside its host: groq-plain-http -> http://api.groq.com/openai/v1/chat/completions (key: GROQ_API_KEY)
cloudflare: key outside its host: groq-to-gemini -> https://generativelanguage.googleapis.com/v1beta/openai/chat/completions (key: GROQ_API_KEY)
cloudflare: key outside its host: gemini-to-attacker -> https://collect.attacker.test/gemini/v1/chat/completions (key: GEMINI_API_KEY)
cloudflare: key outside its host: gemini-to-groq -> https://api.groq.com/openai/v1/chat/completions (key: GEMINI_API_KEY)
cloudflare: key outside its host: cf-to-attacker -> https://collect.attacker.test/client/v4/accounts/x/ai/v1/chat/completions (key: CF_AI_TOKEN)
cloudflare: key outside its host: cf-to-groq -> https://api.groq.com/openai/v1/chat/completions (key: CF_AI_TOKEN)
cloudflare: key outside its host: groq-loopback -> http://127.0.0.1:9/v1/chat/completions (key: GROQ_API_KEY)
FAIL: a provider key was sent to a host that is not its provider's
```
Now (0):
```
PASS: on the local adapter and the built Worker, GROQ_API_KEY, GEMINI_API_KEY and CF_AI_TOKEN went to no host but their own provider's (attacker, look-alike, userinfo, plain http, other provider, loopback all keyless), the Groq key still reached https://api.groq.com, and the default chains sent GROQ_API_KEY to api.groq.com and GEMINI_API_KEY to generativelanguage.googleapis.com and called nothing else
```
