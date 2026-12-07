# Coverage of model-chains (#447)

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
