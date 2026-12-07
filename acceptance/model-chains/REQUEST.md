# Request

Word for word:

> https://github.com/daiyanze/breaker-delta/issues/447 完成这个 issue

## The issue it names (#447, read on 2026-12-07)

### [model-chains] Workers AI over the binding and DeepSeek as a paid fallback

## Summary

Add two providers to the hosted instance's default chains: Workers AI through the Worker's `AI` binding (no token, no account id), and DeepSeek's official API as a cheap paid fallback. Run the eval on both before they enter the defaults.

## Why

Owner decisions (2026-12-07):

- The hosted instance should use as much free quota as possible and stay cheap; a monthly agent or coding subscription (local bridge over a tunnel, OpenCode Go in a Container) is not pursued now.
- Workers AI goes in through the binding, so it needs no `CF_AI_TOKEN` and no account id in a URL. ADR 0023 left it out of the defaults only because its HTTP base URL holds the account id.
- DeepSeek's official API is added as a paid fallback: by the agent's estimate (not measured) a few US dollars a month at hourly runs, and it is reached only when the free tiers are used up.
- The site may be public now; Cloudflare Access on `bd-web` is not needed (#444 step A is dropped).

## What to build

1. **Workers AI provider over the binding**
   - `apps/pipeline/wrangler.jsonc`: `"ai": { "binding": "AI" }` (and in the preview env if previews should call it).
   - A provider the chain can hold that the Cloudflare adapter answers with `env.AI.run(model, { messages })` instead of HTTP. Proposal: a reserved base URL such as `workers-ai://binding`, resolved only in `src/cloudflare`; the core stays free of Cloudflare types (ADR 0018). In local mode the provider is left out of the chain, as a provider without its key is today.
   - The call stays tool-less (invariant 6): messages only, no tools or functions passed.
   - Model: `@cf/openai/gpt-oss-120b` (same model as Groq's, per `docs/providers.md`).
2. **DeepSeek provider**
   - `{ name: "deepseek", baseUrl: "https://api.deepseek.com", apiKeyRef: "DEEPSEEK_API_KEY", model: <current Flash id> }`. Check the live model id on DeepSeek's pricing page (the docs now name `deepseek-flash`; `deepseek-v4-flash` is a legacy alias) and whether thinking mode must be turned off for the contract.
3. **Eval**: add both to `evals/providers.json` `candidates` and run the `evals` workflow (needs `DEEPSEEK_API_KEY` in the `evals` environment; the binding provider may need a Cloudflare-side eval path or an HTTP stand-in, decide in the PR).
4. **Default chains** (proposal, to be confirmed by the eval numbers):
   - assign: Workers AI (binding) -> Groq `openai/gpt-oss-120b` -> DeepSeek Flash
   - summarize: Gemini `gemini-flash-lite-latest` -> DeepSeek Flash -> Groq `openai/gpt-oss-120b`
5. **Docs**: amend ADR 0023 (protected path, the owner merges), update `docs/providers.md` (chains, comparison, keys, budget with DeepSeek's current prices, including peak-hour pricing), and `docs/settings.md` if defaults change.

## Acceptance criteria

- [ ] On Cloudflare, an assign call answered by Workers AI over the binding passes the contract, with no `CF_AI_TOKEN` set.
- [ ] In local mode, the binding provider is skipped and the rest of the chain runs.
- [ ] Both providers have eval numbers in ADR 0023's tables, including zh and ja readability for summarize.
- [ ] The default chains match the eval; a provider whose key is missing is still left out, so a keyless install calls nothing new.
- [ ] `docs/providers.md` lists `DEEPSEEK_API_KEY` and where it comes from; only the secret's name is written down.
- [ ] Each owner decision above is marked as the owner's; each proposal as the agent's (L16).

## Owner steps (after merge)

- Create a DeepSeek API key on platform.deepseek.com and top up (minimum is small); the local agent sets `DEEPSEEK_API_KEY` with `wrangler secret put` from the owner's local credential file (ADR 0019), never through chat.
- `GROQ_API_KEY` and `GEMINI_API_KEY` as in #444 step B. `CF_AI_TOKEN` is no longer needed.

## Related

#444 (owner steps), #54 (official instance), #55 (usage and cost), ADR 0005, 0018, 0019, 0023.

## Definition of done

- [ ] Acceptance criteria met
- [ ] `bun run check` passes
- [ ] Rule changes are tested
- [ ] No invariant in `AGENTS.md` is broken

Size: M. Owner: agent-ok; the owner merges the ADR amendment and sets the keys.


