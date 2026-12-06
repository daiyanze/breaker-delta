# [M6-02d] A desk editor can send any Worker secret to any URL through the provider settings

## Summary
Found in review of the security review (#97, PR #413). A desk editor can change `assignProviders` / `summarizeProviders` on `/admin/settings`. Two fields together leak secrets:

- `baseUrl` accepts any URL (`packages/contracts/src/model.ts`, `ProviderSchema`).
- `apiKeyRef` may name any Worker variable or secret. The Cloudflare adapter resolves it against the whole `env` (`apps/pipeline/src/cloudflare/worker.ts`, `secret: stringVars(env)`), and local mode against the whole process environment.

The next run sends that value as `Authorization: Bearer <value>` to `<baseUrl>/chat/completions` (`packages/judge`). So an editor can read `PROBE_TOKEN`, `REPORT_TOKEN`, `DESK_PASSWORD`, `DESK_PROXY_SECRET` or a provider key, by pointing a provider at a host they control. A reviewer's throwaway test showed the request. The pipeline can also be made to call any URL.

Desk editors are trusted, but a single compromised editor account should not yield every secret.

## Proposal
1. Only provider keys can be resolved. The adapters pass the judge a `secret` port that answers only names on a fixed list of provider key names (`CF_AI_TOKEN`, `GROQ_API_KEY`, `GEMINI_API_KEY`, and the others `docs/providers.md` lists), never `PROBE_TOKEN`, `REPORT_TOKEN` or `DESK_*`.
2. Each key goes only to its own provider's host. A key named in a provider whose `baseUrl` origin is not that key's known host is not sent. Local mode with a key the owner adds keeps working through an explicit setting the owner, not the desk, controls.
3. Settings changes to providers are already audited in `desk_audit`; keep that.

## Acceptance criteria
- [ ] A provider whose `apiKeyRef` names `PROBE_TOKEN` (or any non-provider variable) is sent no key. Tested on both adapters.
- [ ] A provider key is not sent to a `baseUrl` outside its provider's host. Tested.
- [ ] The default chains and local mode with a key in the environment still work.

## Depends on
#97

🤖 Generated with [Claude Code](https://claude.com/claude-code)
