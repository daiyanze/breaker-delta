# Evidence: model-chains

**blocked: see BLOCKED.md** · 4 of 6 checks pass · head 975108d4+changes · plan 420f3a2 · lock 5e7fa5dbf968
2026-12-07T14:55:26.635Z · onus 0.10.0 · node v26.7.0 · runtime unknown · model unknown

## No check proves these

- not verified: On Cloudflare, an assign call answered by Workers AI over the binding passes the contract, with no `CF_AI_TOKEN` set. Check 1 runs the built Worker in miniflare with the `ai` binding of wrangler.jsonc bound to a stand-in reached over RPC; it cannot reach real Workers AI, so the real `@cf/openai/gpt-oss-120b` answer shape is not seen. The stand-in answers in several shapes at once (`response`, `choices`, `output`, `output_text`).
- not verified: Both providers have eval numbers in ADR 0023's tables, including zh and ja readability for summarize. Check 3 reads the counts written in the ADR; it cannot tell a measured count from a written one. Real model calls happen only in the `evals` workflow.
- not verified: Run the eval on both before they enter the defaults. Check 3 sees DeepSeek in `candidates`, its key passed from the workflow's secrets, and the eval accepting the file offline; not a run.
- not covered: the binding provider may need a Cloudflare-side eval path or an HTTP stand-in, decide in the PR. No check proves how the Workers AI numbers were measured.
- not verified: The default chains match the eval. Check 4 compares the seeded chains with ADR 0023's counted chain rows, not with an eval output.
- not covered: Check the live model id on DeepSeek's pricing page (the docs now name `deepseek-flash`; `deepseek-v4-flash` is a legacy alias) and whether thinking mode must be turned off for the contract. No check can reach DeepSeek; check 4 only reads the id the defaults ship.
- not covered: `apps/pipeline/wrangler.jsonc`: `"ai": { "binding": "AI" }` (and in the preview env if previews should call it). Check 1 needs the top-level binding; the preview env is optional and unchecked.
- not covered: Proposal: a reserved base URL such as `workers-ai://binding`, resolved only in `src/cloudflare`; the core stays free of Cloudflare types (ADR 0018). Check 2 proves local mode never calls the binding provider; where it is resolved is left to `bun run check` (typecheck, check-deps), which no check here runs.
- not covered: The call stays tool-less (invariant 6) for DeepSeek. Check 1 proves it for the binding call only.
- not covered: Docs: amend ADR 0023 (protected path, the owner merges), update `docs/providers.md` (chains, comparison, keys, budget with DeepSeek's current prices, including peak-hour pricing), and `docs/settings.md` if defaults change. Checks 3, 4 and 6 read ADR 0023's tables and check 5 the key row; the comparison, the budget, the prices and `docs/settings.md` are unchecked.
- not verified: `docs/providers.md` lists `DEEPSEEK_API_KEY` and where it comes from; only the secret's name is written down. Check 5 reads the text and scans tracked files for a key-like value; it cannot see the hosted secret stores.
- not verified: Each owner decision above is marked as the owner's; each proposal as the agent's (L16). Check 6 reads the "decided by" tables of ADR 0023 and `docs/providers.md` by topic patterns; it cannot judge the wording of each row.
- not verified: In local mode, the binding provider is skipped and the rest of the chain runs. Check 2 runs the local adapter (`startPipeline`) in process with fixture sources and a stub model fetch, not the `bun run local` launcher.
- not covered: Owner steps (after merge): the DeepSeek key, `wrangler secret put`, `GROQ_API_KEY` and `GEMINI_API_KEY`, `CF_AI_TOKEN` no longer needed.
- not covered: `bun run check` passes.
- not covered: Rule changes are tested.
- not covered: No invariant in `AGENTS.md` is broken.

## Request

> # Request
> 
> Word for word:
> 
> > https://github.com/daiyanze/breaker-delta/issues/447 完成这个 issue
> 
> ## The issue it names (#447, read on 2026-12-07)
> 
> ### [model-chains] Workers AI over the binding and DeepSeek as a paid fallback
> 
> ## Summary
> 
> Add two providers to the hosted instance's default chains: Workers AI through the Worker's `AI` binding (no token, no account id), and DeepSeek's official API as a cheap paid fallback. Run the eval on both before they enter the defaults.
> 
> ## Why
> 
> Owner decisions (2026-12-07):
> 
> - The hosted instance should use as much free quota as possible and stay cheap; a monthly agent or coding subscription (local bridge over a tunnel, OpenCode Go in a Container) is not pursued now.
> - Workers AI goes in through the binding, so it needs no `CF_AI_TOKEN` and no account id in a URL. ADR 0023 left it out of the defaults only because its HTTP base URL holds the account id.
> - DeepSeek's official API is added as a paid fallback: by the agent's estimate (not measured) a few US dollars a month at hourly runs, and it is reached only when the free tiers are used up.
> - The site may be public now; Cloudflare Access on `bd-web` is not needed (#444 step A is dropped).
> 
> ## What to build
> 
> 1. **Workers AI provider over the binding**
>    - `apps/pipeline/wrangler.jsonc`: `"ai": { "binding": "AI" }` (and in the preview env if previews should call it).
>    - A provider the chain can hold that the Cloudflare adapter answers with `env.AI.run(model, { messages })` instead of HTTP. Proposal: a reserved base URL such as `workers-ai://binding`, resolved only in `src/cloudflare`; the core stays free of Cloudflare types (ADR 0018). In local mode the provider is left out of the chain, as a provider without its key is today.
>    - The call stays tool-less (invariant 6): messages only, no tools or functions passed.
>    - Model: `@cf/openai/gpt-oss-120b` (same model as Groq's, per `docs/providers.md`).
> 2. **DeepSeek provider**
>    - `{ name: "deepseek", baseUrl: "https://api.deepseek.com", apiKeyRef: "DEEPSEEK_API_KEY", model: <current Flash id> }`. Check the live model id on DeepSeek's pricing page (the docs now name `deepseek-flash`; `deepseek-v4-flash` is a legacy alias) and whether thinking mode must be turned off for the contract.
> 3. **Eval**: add both to `evals/providers.json` `candidates` and run the `evals` workflow (needs `DEEPSEEK_API_KEY` in the `evals` environment; the binding provider may need a Cloudflare-side eval path or an HTTP stand-in, decide in the PR).
> 4. **Default chains** (proposal, to be confirmed by the eval numbers):
>    - assign: Workers AI (binding) -> Groq `openai/gpt-oss-120b` -> DeepSeek Flash
>    - summarize: Gemini `gemini-flash-lite-latest` -> DeepSeek Flash -> Groq `openai/gpt-oss-120b`
> 5. **Docs**: amend ADR 0023 (protected path, the owner merges), update `docs/providers.md` (chains, comparison, keys, budget with DeepSeek's current prices, including peak-hour pricing), and `docs/settings.md` if defaults change.
> 
> ## Acceptance criteria
> 
> - [ ] On Cloudflare, an assign call answered by Workers AI over the binding passes the contract, with no `CF_AI_TOKEN` set.
> - [ ] In local mode, the binding provider is skipped and the rest of the chain runs.
> - [ ] Both providers have eval numbers in ADR 0023's tables, including zh and ja readability for summarize.
> - [ ] The default chains match the eval; a provider whose key is missing is still left out, so a keyless install calls nothing new.
> - [ ] `docs/providers.md` lists `DEEPSEEK_API_KEY` and where it comes from; only the secret's name is written down.
> - [ ] Each owner decision above is marked as the owner's; each proposal as the agent's (L16).
> 
> ## Owner steps (after merge)
> 
> - Create a DeepSeek API key on platform.deepseek.com and top up (minimum is small); the local agent sets `DEEPSEEK_API_KEY` with `wrangler secret put` from the owner's local credential file (ADR 0019), never through chat.
> - `GROQ_API_KEY` and `GEMINI_API_KEY` as in #444 step B. `CF_AI_TOKEN` is no longer needed.
> 
> ## Related
> 
> #444 (owner steps), #54 (official instance), #55 (usage and cost), ADR 0005, 0018, 0019, 0023.
> 
> ## Definition of done
> 
> - [ ] Acceptance criteria met
> - [ ] `bun run check` passes
> - [ ] Rule changes are tested
> - [ ] No invariant in `AGENTS.md` is broken
> 
> Size: M. Owner: agent-ok; the owner merges the ADR amendment and sets the keys.

## Not passed

### 3-eval-numbers.mjs: FAIL (1)

Before, at the lock (1):
```
FAIL: the seeded default chains have no DeepSeek provider, so its model id is unknown
```
Now (1):
```
FAIL: docs/adr/0023-model-selection.md's tables have no counted row for: Workers AI @cf/openai/gpt-oss-120b assign; Workers AI @cf/openai/gpt-oss-120b summarize (with zh and ja readable); DeepSeek deepseek-flash assign; DeepSeek deepseek-flash summarize (with zh and ja readable)
```

### 4-default-chains.mjs: FAIL (1)

Before, at the lock (1):
```
FAIL: the default assign chain has no Workers AI (@cf/openai/gpt-oss-120b): groq openai/gpt-oss-120b -> gemini gemini-flash-lite-latest
```
Now (1):
```
FAIL: docs/adr/0023-model-selection.md has no counted assign chain row naming the default chain in order: workers-ai @cf/openai/gpt-oss-120b -> groq openai/gpt-oss-120b -> deepseek deepseek-flash
```

## Project tests: pass

`bun test`

## Passed

### 1-cloudflare-binding-assign.mjs: pass

Before, at the lock (1):
```
FAIL: apps/pipeline/wrangler.jsonc binds no Workers AI (`ai.binding`)
```
Now (0):
```
PASS: on the built Worker with no CF_AI_TOKEN, assign called @cf/openai/gpt-oss-120b over the AI binding (1 call, messages only, no tools) and its answer placed 2/2 echoes
```

### 2-local-skips-binding.mjs: pass

Before, at the lock (1):
```
FAIL: the seeded default assign chain has no Workers AI binding provider (@cf/openai/gpt-oss-120b): groq openai/gpt-oss-120b -> gemini gemini-flash-lite-latest
```
Now (0):
```
PASS: local mode skipped the Workers AI binding provider and assign ran on groq openai/gpt-oss-120b, placing 70/70 echoes
```

### 5-deepseek-key-doc.mjs: pass

Before, at the lock (1):
```
FAIL: docs/providers.md does not name DEEPSEEK_API_KEY
```
Now (0):
```
PASS: docs/providers.md names DEEPSEEK_API_KEY with where it comes from (platform.deepseek.com), and no tracked file holds a value for it
```

### 6-who-decided.mjs: pass

Before, at the lock (1):
```
FAIL: no row marks as the owner's (2026-12-07): free quota and cheap, no subscription; Workers AI through the binding; DeepSeek as a paid fallback; the site public, no Cloudflare Access
```
Now (0):
```
PASS: the decision records mark the 4 owner decisions of 2026-12-07 as the owner's and the default chains and DeepSeek's cost estimate as the agent's (4 owner rows, 10 agent rows)
```
