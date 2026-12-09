# Set up a new install from the desk (first-run setup)

**What it is.** The first time the desk is opened after an install, `/admin`
is first-run setup (#153, board 46): who can open the desk (configuration,
shown), who writes the summaries (a provider and its key, tested with one
call, or none for titles only), which source groups to read (a starter set
of 8 ticked, the rest of the list to add), and the first scan. Local mode
runs nothing until step 4 asks for it (`BD_SETUP=wait`, the default; `skip`
runs at once and counts setup as finished, so `/admin` opens on the tabs; which `verify-local up` and the CI smoke tests use). Until a
run is done the front page is the empty state. A desk closed midway opens
at the step left. Every choice can be changed in the Settings tab
(`/admin?tab=settings`), which stays reachable while setup is open.

**How to reach it.** By hand, without `BD_SETUP=skip`:
`BD_DATA_DIR=$(mktemp -d) BD_SOURCES=fixtures MODEL_DRIVER=fake bun run local`,
then open the desk. A key typed in step 2 goes to `keys.env` beside the
database (owner-only), never to `settings`; on Cloudflare the step names the
Worker secret to set (`SUMMARY_KEY_ANTHROPIC`, `SUMMARY_KEY_OPENAI`) and
tests it.

**Correct looks like:**

- `setup_steps` gains `summaries` (the preset, or `none`), `sources` and
  `scan` as the steps are settled; `desk_audit` has `setup_key_test`,
  `setup_summaries`, `setup_sources` and `setup_scan` rows with no key in
  them.
- Before step 4 `runs` is empty; after it, one run, then setup is finished
  and `/admin` is the tabs.
- With summaries set to none, `summaries` stays empty after the run, even
  with `MODEL_DRIVER=fake`.
- Step 2 offers "Recommended: the default model chains" first (#451),
  naming the keys it reads; it tests each provider whose key is set, then
  sets the assign and summarize chains to the defaults (`setup_steps`
  choice `recommended`). Once the summarize chain can call a model, set
  however, step 2 shows "Set in Settings" with no preset to pick and
  writes no `setup_steps` row. "Skip summaries" says it empties all three
  chains. An empty or keyless chain is said on the step
  (`features/settings.md`, "The model chains").

**Check it** (ids and counts only):

```sh
bun scripts/verify-local.ts sql "SELECT step, choice FROM setup_steps"
bun scripts/verify-local.ts sql "SELECT action FROM desk_audit WHERE action LIKE 'setup_%'"
bun scripts/verify-local.ts sql "SELECT COUNT(*) FROM runs"
```
