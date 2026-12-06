# Coverage

Sentences of the request that no check proves:

- not covered: Found in review of the security review (#97, PR #413). (history, nothing to check)
- not covered: Desk editors are trusted, but a single compromised editor account should not yield every secret. (the aim; checks 1 and 2 prove its parts, run with settings written straight into the database, not through `/admin/settings` with a signed-in editor)
- not covered: The pipeline can also be made to call any URL. (no criterion asks to stop keyless calls; check 1 relies on a keyless provider still being called)
- not covered: The adapters pass the judge a `secret` port that answers only names on a fixed list of provider key names (`CF_AI_TOKEN`, `GROQ_API_KEY`, `GEMINI_API_KEY`, and the others `docs/providers.md` lists), never `PROBE_TOKEN`, `REPORT_TOKEN` or `DESK_*`. (how it is built is not checked; check 1 proves what leaves the machine, whatever layer filters it)
- not covered: Local mode with a key the owner adds keeps working through an explicit setting the owner, not the desk, controls. (the setting is not named in the request, so no check can set it; check 2's defaults run covers local mode with the default keys in the environment)
- not covered: Settings changes to providers are already audited in `desk_audit`; keep that. (existing behaviour, not a criterion; the project's own desk tests cover it)
- not verified: The default chains and local mode with a key in the environment still work. (no check of its own: on its own it passes before the work, so it is folded into check 2, which fails until criterion 2 is met; check 2's second run proves the requests leave with the right key for the right host; the model endpoints are stand-ins that answer 500, so no real provider is called)
- not verified: Tested on both adapters. (the Cloudflare adapter runs as wrangler builds it, in miniflare, not on a deployed Worker with real `wrangler secret put` secrets)
