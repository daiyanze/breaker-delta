# Model providers

> Running an instance is explained in the guide,
> [models.md](guide/en/models.md). This page keeps what contributors need:
> the reasons behind each choice, and the details the guide leaves out.

Which model endpoints Breaker Delta uses, and why (#15). ADR 0005 sets the
mechanism: an ordered chain of OpenAI-compatible endpoints per task, held
in settings. No provider is built into the code; the chains below are what
an installation is set up with.

- **Owner's decisions (2026-11-22):** the hosted providers are Workers AI,
  Groq and Gemini; local mode uses the user's own agent first.
- **Owner's decisions (2026-11-23):** which chain each provider is in, the
  order inside each chain, the models in the table below, and the keys in
  "Keys". The agent proposed them; the owner confirmed them.
- **Owner's decisions (2026-11-26):** OpenCode Go `deepseek-v4.1-flash` was
  added to the end of the eval's chains (#261), then removed the same day:
  it answered no case, every call failing `http-400` (#265's per-provider
  report). By the agent's own probe (one request without a key, not
  reviewed), the endpoint refuses a request without an `x-opencode-session`
  header; OpenCode's docs describe Go as for coding agents' traffic,
  which an eval of news summaries is not. The hosted chains below never
  held it.
- **Owner's decisions (2026-12-07, #447):** the hosted instance uses as
  much free quota as possible and stays cheap, with no monthly agent or
  coding subscription for now; Workers AI goes in through the Worker's
  `AI` binding, with no `CF_AI_TOKEN` and no account id; DeepSeek's
  official API is a paid fallback; the site may be public, so Cloudflare
  Access on `bd-web` is not needed. The chains, DeepSeek's model and its
  cost estimate below are the agent's proposal (ADR 0023, amendment of
  2026-12-07), pending the eval.

Free tiers change often. The figures below were read on 2026-11-22, mostly
from recent third-party readings of the providers' own pages (September to
November 2026). Check the provider's console before relying on a number.

**How a run picks its model (#42).** The `MODEL_DRIVER` variable, the same
name in every adapter (`apps/pipeline/src/core/model.ts`): unset means the
chains from settings, `assignProviders` for assign and `summarizeProviders`
for summarize, read at the start of each run. A task has no model when its
chain is empty or when it has no prompt to send: its step is skipped, no
call is made, its echoes or waves wait for a later run, and the rest of the
run (compute, the board, publish) goes on. The prompts are `PROMPTS` in
`@bd/judge`: assign ships `assign-v2` (#43, scope and category #655) and summarize `summarize-v4`
(#44). The attend step (#675, the attention gate) sends `attend-v1` over
the assign chain; with no assign chain it is skipped and no topic forms a
wave until it has a score, unless `attentionThreshold` is 0. Both chains are also empty by default, so no provider is called until
the owner sets one. `fake` is the
deterministic fake driver (#31) for both tasks, whatever the chains say; its
texts are marked `[fake]`. verify-local instances run with `fake`. This is
the agent's proposal (#36, #42), not reviewed.

## Chains

| Mode | assign (frequent, simple) | summarize (rare, demanding; en, zh, ja) |
| --- | --- | --- |
| Local mode | local bridge, then the hosted chain if set | local bridge, then the hosted chain if set |
| Hosted instance | Workers AI `@cf/openai/gpt-oss-120b` (binding), Groq `openai/gpt-oss-120b`, DeepSeek `deepseek-flash` | Gemini `gemini-flash-lite-latest`, DeepSeek `deepseek-flash`, Groq `openai/gpt-oss-120b` |

**The defaults (ADR 0023, #52, #447).** A new installation's settings hold
the hosted chains above. A provider whose key is not set is left out, and a
chain with no provider left is skipped. Workers AI has the base URL
`workers-ai://binding` and no key: the Cloudflare adapter answers it
through the Worker's `AI` binding (`env.AI.run`, messages only), and where
there is no binding (local mode, the eval) it is left out. So a keyless
local install calls nothing, and a keyless Cloudflare install calls only
Workers AI, on the account's free allowance. DeepSeek is sent
`thinking: { type: "disabled" }` (the provider's `thinking: "off"`), so it
answers without a reasoning pass. Which agent proposed what and who decided
is in the amendment of ADR 0023.

**Local mode uses the user's own agent first.** The local bridge (ADR 0005,
#49) turns a request into one tool-less call to an agent CLI on the user's
machine. It costs the user no API quota and needs no key. Hosted providers
are a fallback, used only if the user configured them. Fetched content
reaches that agent only as data in a tool-less call (invariant 6).

## Local bridge

How the bridge works is the agent's proposal (#49), not reviewed.

`apps/local/bridge.ts` is a small HTTP service that the launcher starts
when `BD_BRIDGE_COMMAND` is set. It answers `POST /v1/chat/completions`, the
request the judge sends, by running the command once per request: the
conversation goes to the command's stdin (one user message as it is,
anything else as a transcript in role tags), and its stdout is the answer.
The command is configured, not built in; nothing is put in its arguments.

```sh
BD_BRIDGE_COMMAND='["claude","--print","--tools","","--strict-mcp-config","--setting-sources","","--disable-slash-commands","--no-session-persistence"]' bun run local
```

Then put the bridge in a chain in settings, with no `apiKeyRef`:
`{"name": "bridge", "baseUrl": "http://127.0.0.1:8789/v1", "model": "local-agent"}`.
The bridge does not read `model`; it echoes it back. Both tasks have a
shipped prompt (assign since #43, summarize since #44), so a bridge in
either chain is called.

**Why that command makes a tool-less call (invariant 6).** For Claude Code
2.1.323, checked on 2026-11-25 on a harmless prompt ("Reply with the single
word OK."), never on fetched text, with the agent's reduced environment
below: its `stream-json` start-up record listed `tools: []`,
`mcp_servers: []`, `skills: []` and `slash_commands: []`, and the bridge
answered `OK`.

| Flag | What it removes |
| --- | --- |
| `--print` | the interactive session: one answer, then the process exits |
| `--tools ""` | every built-in tool (Bash, file edits, web fetch, sub-agents) |
| `--strict-mcp-config` with no `--mcp-config` | every MCP server, so no tool from one |
| `--setting-sources ""` | the user, project and local settings, so their hooks, plugins and permission rules (managed settings still apply) |
| `--disable-slash-commands` | skills and commands |
| `--no-session-persistence` | the saved transcript, which would hold fetched text |

For a `claude` command the launcher accepts exactly these six flags, each
once, in any order, plus `--model <name>` once. `--print` may be `-p`;
`--tools ""` and `--setting-sources ""` may be written `--tools=` and
`--setting-sources=`, and take no other value. Any other flag, a repeated
one (a second `--tools Bash`), or a value for `--tools` or
`--setting-sources` stops the launcher with exit 2 (`toollessProblem` in
`apps/local/bridge.ts`). That check reads the arguments; it is not a
sandbox. Another CLI is not checked: the launcher warns, and making it
tool-less is the user's job. No other CLI's flags have been checked yet.

The bridge adds guards of its own:

- Each call runs in a new empty folder that is deleted afterwards, so there
  is no project to read or change even if a tool were left on.
- The agent gets a reduced environment, not the launcher's: what a program
  needs to run and Claude Code's own sign-in (`AGENT_ENV` in
  `apps/local/bridge.ts`): `PATH`, `HOME`, `USER`, `LOGNAME`, `SHELL`,
  `TMPDIR`, `LANG`, `LC_ALL`, `LC_CTYPE`, `TZ`, the `XDG_*` folders, the
  Windows system and profile folders (`Path`, `PATHEXT`, `SystemRoot`,
  `windir`, `ComSpec`, `USERPROFILE`, `USERNAME`, `HOMEDRIVE`, `HOMEPATH`,
  `APPDATA`, `LOCALAPPDATA`, `PROGRAMDATA`, `TEMP`, `TMP`), the proxy and
  certificate variables (`HTTP_PROXY`, `HTTPS_PROXY`, `NO_PROXY`, their
  lower-case forms, `NODE_EXTRA_CA_CERTS`, `SSL_CERT_FILE`), and
  `ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN`, `ANTHROPIC_BASE_URL`,
  `CLAUDE_CODE_OAUTH_TOKEN`, `CLAUDE_CONFIG_DIR`. `BD_BRIDGE_ENV` adds more
  names, comma-separated, for another CLI's sign-in; it may not name the
  app's own (`BD_*`, `PROBE_TOKEN`, `REPORT_TOKEN`, `MODEL_DRIVER`,
  `CF_AI_TOKEN`, `GROQ_API_KEY`, `GEMINI_API_KEY`, `DEEPSEEK_API_KEY`,
  `OPENCODE_GO_API_KEY`,
  `CLOUDFLARE_*`). So the app's tokens and the provider keys never reach a
  process that reads fetched text.
- A request that offers tools (`tools`, `functions`) or asks to stream is
  refused before the command runs.
- It listens on 127.0.0.1 only, and answers only requests addressed to
  `127.0.0.1` or `localhost` on its port with no `Origin` header, so a web
  page open in a browser cannot use it.

The command's stderr is neither logged nor returned, since it may repeat
the prompt; a failure is reported by exit code (HTTP 502). A call past
`BD_BRIDGE_TIMEOUT_SECONDS` (default 120, 1 to 86400) answers 504 at once,
and a call whose client hung up ends too: in both cases, and after every
answer, the agent and every process it started are killed. On macOS and
Linux the agent leads its own process group and the group gets SIGKILL. On
Windows `taskkill /T /F` ends the tree under the agent; a process that
already left that tree (its parent exited first) is not reached, and the
Windows path is not tested in CI. Port: `BD_BRIDGE_PORT`, default 8789, 0
for a free one. A value the launcher cannot use for any of these stops it
with exit 2. They are launcher variables like `BD_PORT`, not settings: the
bridge is a separate service that does not read the database.

The judge waits 60 seconds per call (`packages/judge`), less than the
bridge's default, so a slower agent answer is cut off by the judge first and
the chain moves on. Measuring how long a real agent takes is for #43 and #44.

## Job queue: the hosted instance's model work from your machine

ADR 0025 (#457) for summarize, ADR 0030 (#603) for assign. The hosted
pipeline hands model work to a runner on the owner's machine, which answers it with his own Claude Code through the
bridge and sends the answers back. Cloudflare never calls the machine: the
runner asks.

1. On `bd-pipeline`: set the secret `BD_JOBS_TOKEN`, and allow a Cloudflare
   Access service token on its Access application (ADR 0019).
2. In the settings, put `{ "name": "local-agent", "baseUrl": "queue://local",
   "model": "local" }` first in `summarizeProviders`; the entries after it
   are the chain a job falls back to. The `name` is what the site shows as
   the writer. To have the runner place echoes in topics too (ADR 0030),
   put the same entry first in `assignProviders`. With both, the hosted
   instance calls no model API while the runner keeps up. An echo is then
   placed one run later than by a hosted model.
3. On the machine, in your own terminal (not inside a coding agent; the
   runner refuses to start where `CLAUDECODE` is set), put the variables in
   the environment the runner starts with, never in the repository folder
   or a coding agent's environment. A file outside the repository that you
   source keeps the secrets out of shell history:

```sh
# ~/.config/bd/jobs.env (chmod 600), sourced with: set -a; . ~/.config/bd/jobs.env; set +a
BD_JOBS_URL=https://bd-pipeline.<account>.workers.dev
BD_JOBS_TOKEN=...
BD_JOBS_ACCESS_ID=...
BD_JOBS_ACCESS_SECRET=...
BD_BRIDGE_COMMAND='["claude","--print","--tools","","--strict-mcp-config","--setting-sources","","--disable-slash-commands","--no-session-persistence"]'
```

```sh
bun run jobs
```

On a Mac, `apps/local/launchd/` starts it at login and keeps it running
(ADR 0030): see its README.

The runner takes only a tool-less `claude` command (the flags above, plus
`--model <name>` if you want one). Other variables: `BD_JOBS_POLL_SECONDS`
(60, 10 to 600), `BD_JOBS_MODEL` (the model name reported with each answer,
`claude-code`), `BD_BRIDGE_TIMEOUT_SECONDS` (120, at most 280 here) and
`BD_BRIDGE_ENV` (as for the local bridge). It asks only for jobs of its
checkout's summarize prompt version (another version gets none and says
so), skips a job that would expire before a call and its retry could end,
and logs job ids and outcomes only. A job nobody answers within
`queueFallbackMinutes` (30) goes to the rest of the chain; with no valid
poll for that long the queue is skipped altogether, and `/__report` shows
`queue-silent`. `bun run jobs --once` polls once and exits: 0 when done, 1
when the pipeline was unreachable, refused the token or runs another prompt
version, 2 on bad configuration.

Check Anthropic's terms for using a personal subscription this way before
turning it on (ADR 0005).

## Comparison

| Provider | Free allowance | Terms and risks | Use |
| --- | --- | --- | --- |
| Cloudflare Workers AI | 10,000 Neurons a day, on the free and paid Workers plans. gpt-oss-120b costs about 31,800 Neurons per million input tokens and 68,200 per million output tokens. | Same account as the pipeline, reached through the `AI` binding, no token. Ongoing allowance, not a credit. | assign first |
| DeepSeek (official API) | None: paid per token (prices in "Budget"). | Paid; reached only when the free providers before it fail. | summarize second; assign last |
| Groq | Base limits Groq lists for gpt-oss-120b (its page labels them the Developer plan's; the free plan may be lower): 30 requests a minute, 1,000 a day, 8,000 tokens a minute, 200,000 tokens a day, per organisation. | A third-party reading says Groq does not train on API data; not yet confirmed in Groq's own terms. | Both chains |
| Google Gemini (AI Studio) | Flash and Flash-Lite are free within per-project limits. Google no longer publishes the numbers; they are shown in the AI Studio console. | Free-tier requests may be used to improve Google products. The inputs are public items, so this is acceptable. | summarize first, as Flash-Lite (Flash was overloaded during verification; zh and ja quality not yet checked, M2 evals); assign last |
| OpenRouter `:free` models | 20 requests a minute; 50 a day, or 1,000 a day after $10 of lifetime credit. | Free models come and go without notice. | Not chosen; a candidate if the chosen quotas run short |
| Cerebras | No renewing free tier since 2026; new accounts get a one-time trial credit. | Not free over time. | Not used |
| GitHub Models | Free and rate-limited. | GitHub says the free use is not designed for production. A public service would break that. | Not used |
| Workers AI, smaller models (read 2026-12-12) | Same 10,000 Neurons a day. `@cf/zai-org/glm-4.7-flash`: 5,500 Neurons per million input tokens, 36,400 per million output; `@cf/google/gemma-4-26b-a4b-it`: 9,091 and 27,273. Past the allowance, $0.011 per 1,000 Neurons on Workers Paid. | Same binding as gpt-oss-120b, no key. Roughly a third of gpt-oss-120b's Neurons per summary (agent's estimate). | Eval candidates (agent's proposal, 2026-12-12) |
| NVIDIA build.nvidia.com | Free, about 40 requests a minute (forum reports, not NVIDIA's documentation). | Users describe it as for development, not production. | Not used |
| Zhipu BigModel `glm-4.7-flash` | Free Flash models; low concurrency (about one request at a time). | Mainland China platform; sign-up needs a phone number. | Not used; a candidate for zh |
| Mistral | API calls need prepaid credits since the free mode covers no API use (Mistral's tier page, read 2026-12-12). | Not free. | Not used |

## Budget

One summary is roughly 3,000 input and 500 output tokens; one assign call
is smaller. These are estimates until M2 measures real prompts (evals).

- On Workers AI with gpt-oss-120b, a summary is about 130 Neurons, so the
  free 10,000 a day would cover about 75 summaries if nothing else used it.
  The assign chain draws on the same allowance first.
- On Groq, 200,000 tokens a day per model covers about 55 summaries, and
  8,000 tokens a minute allows about two summaries a minute.
- Gemini publishes no free-tier numbers; the console shows them per project.

- On DeepSeek `deepseek-flash`, read from DeepSeek's pricing page on
  2026-12-07, per million tokens: input $0.15 on a cache miss and $0.003
  on a hit, output $0.60, off-peak. Peak hours cost twice that: 01:00 to
  04:00 and 06:00 to 10:00 UTC, Monday to Friday, except Chinese public
  holidays. A summary of 3,000 input and 500 output tokens is then about
  $0.00075 off-peak and $0.0015 at peak; 72 a day all on DeepSeek would be
  roughly $2 to $3.50 a month. That is the agent's estimate, not measured,
  and DeepSeek is only reached when the free providers before it fail.

So no single free tier carries 72 summaries a day (the default
`summariesPerRun` of 3 at hourly runs) together with assign. The three
together likely do, but that is not measured. If one summary is written in
all three languages at once, output tokens grow several times and the
budget shrinks to match. `summariesPerRun` is a setting, so it can be
lowered without a release once real usage is known.

## Keys

Keys are never stored in settings: a provider names the secret or
environment variable that holds its key (`apiKeyRef`).

How a key is read is the agent's proposal (#42), not reviewed: each run
reads it through the adapter, from the process environment in local mode
and from a Worker secret on Cloudflare (`wrangler secret put GROQ_API_KEY`).
The key is trimmed and goes only into the request's authorization header. A
provider whose secret is not set, is empty, or holds a control character
(CR, LF, NUL) is left out of the chain, not called without its key.

A key goes only to its own provider's host (#414). The chains are settings,
which a desk editor can change, so without this an editor could name
`PROBE_TOKEN` as a provider's key and point its `baseUrl` at their own
server. Each run reads a key only when its name is a provider key and the
provider's `baseUrl` is `https://` on that key's host, with no user name in
the URL: `CF_AI_TOKEN` to `api.cloudflare.com`, `GROQ_API_KEY` to
`api.groq.com`, `GEMINI_API_KEY` to `generativelanguage.googleapis.com`,
`DEEPSEEK_API_KEY` to `api.deepseek.com` (`PROVIDER_KEY_HOSTS` in `apps/pipeline/src/core/model.ts`). Any other
provider is left out of the chain, as with a missing key, and its secret is
never read. The app's own secrets (`PROBE_TOKEN`, `REPORT_TOKEN`, `DESK_*`,
`CLOUDFLARE_*`, `BD_*`) are never keys.

To use another provider with a key, the owner sets `BD_PROVIDER_KEYS` in
the deployment, not in the desk: `NAME=host` pairs, comma-separated, and a
name may repeat for more hosts. For example,
`BD_PROVIDER_KEYS=OPENROUTER_API_KEY=openrouter.ai` locally, or a Worker
variable on Cloudflare. `scripts/eval.ts` reads the same variable.

The key names and the arrangement in the table below were confirmed by the
owner on 2026-11-23.

| Provider | Key | Where it comes from |
| --- | --- | --- |
| Workers AI | none on Cloudflare | The pipeline Worker's `AI` binding (`apps/pipeline/wrangler.jsonc`), since #447: no secret. `CF_AI_TOKEN` (an account-owned token with Workers AI permissions only, base URL `https://api.cloudflare.com/client/v4/accounts/<account id>/ai/v1`) is no longer needed by the pipeline; the `evals` environment uses it with `CF_ACCOUNT_ID` to measure the same model over HTTP. |
| DeepSeek | `DEEPSEEK_API_KEY` | An API key created at https://platform.deepseek.com (API keys), on an account topped up with a small balance. The local agent sets it with `wrangler secret put DEEPSEEK_API_KEY` from the owner's local credential file (ADR 0019), never through chat; the `evals` environment holds it as a secret. Only the name is written down. |
| Groq | `GROQ_API_KEY` | https://console.groq.com/keys |
| Gemini | `GEMINI_API_KEY` | Google AI Studio, in a Google Cloud project used only for Breaker Delta, so its quota is not shared. |
| OpenCode Go (removed 2026-11-26) | `OPENCODE_GO_API_KEY` | No longer used: see the decisions above. The bridge still refuses to pass this name to the agent (`BD_BRIDGE_ENV`), so a key left in the environment cannot reach it. The owner may delete the `evals` secret. |

## Verification (#15)

One minimal chat-completions request per endpoint, sent by the owner from
the home machine on 2026-11-23 ("Reply with OK", up to 200 tokens):

| Endpoint | Model | Result |
| --- | --- | --- |
| Workers AI | `@cf/openai/gpt-oss-120b` | `OK`, finish `stop` |
| Groq | `openai/gpt-oss-120b` | `OK`, finish `stop`; 90 tokens, about 0.04 s |
| Gemini | `gemini-flash-lite-latest` | `OK` on the first try |
| Gemini | `gemini-flash-latest` | `503 UNAVAILABLE` ("high demand") on one request; not retried (the retry run was stopped after Flash-Lite answered) |

Notes from the run:

- `gpt-oss-120b` is a reasoning model: with `max_tokens: 5` it returned an
  empty answer and no error, because reasoning used the whole budget. The
  judge sets no `max_tokens` and already counts an empty answer as a failed
  attempt (`packages/judge`), so the chain moves on. Any future token cap
  must leave room for reasoning.
- Gemini Flash was overloaded at the time and Flash-Lite answered, so the
  summarize chain starts with Flash-Lite. A free tier can refuse a
  request at peak times; that is what the chain's fallback is for (ADR 0005).
- The Gemini OpenAI-compatible endpoint returns errors as a JSON array
  (`[{"error": ...}]`), not an object. The judge does not read error
  bodies: a non-2xx status alone fails the attempt.

## Sources

- Cloudflare Workers AI pricing: https://developers.cloudflare.com/workers-ai/platform/pricing/
- Groq rate limits: https://console.groq.com/docs/rate-limits
- Gemini API rate limits: https://ai.google.dev/gemini-api/docs/rate-limits
- OpenRouter limits: https://openrouter.ai/docs/api-reference/limits
- DeepSeek pricing: https://api-docs.deepseek.com/quick_start/pricing
- DeepSeek thinking mode: https://api-docs.deepseek.com/guides/thinking_mode
- Workers AI gpt-oss-120b: https://developers.cloudflare.com/workers-ai/models/gpt-oss-120b/
- Cerebras rate limits: https://inference-docs.cerebras.ai/support/rate-limits
- GitHub Models, responsible use: https://docs.github.com/en/github-models/responsible-use-of-github-models
- Workers AI GLM-4.7 Flash: https://developers.cloudflare.com/ai/models/@cf/zai-org/glm-4.7-flash/
- Workers AI Gemma 4 26B A4B: https://developers.cloudflare.com/ai/models/@cf/google/gemma-4-26b-a4b-it/
- Mistral tiers: https://docs.mistral.ai/deployment/ai-studio/tier
