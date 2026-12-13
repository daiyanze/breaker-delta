---
title: Models.
summary: Who groups echoes and writes summaries, and how to give an instance a model.
updated: 2026-12-11
group: self-hosting
order: 23
---

## What a model does here

A language model does three jobs, each with its own chain of providers:

- **Grouping** (`assignProviders`): which topic each new echo belongs to.
  Without it no topic forms, so no wave either.
- **Summaries** (`summarizeProviders`): the summary of each wave, its
  translations and its test.
- **Verdicts** (`reviewProviders`): the outcome proposed for a test that
  came due. Empty by default.

A model never decides whether a topic is a wave, its height or its rank,
and it never writes a link the site shows: code does all of that. A model
sees fetched text only in calls with no tools.

## Chains

A chain is a list of providers, tried in order: when one fails or has no
key, the next is asked. Each provider is any endpoint that speaks the
OpenAI chat API:

```json
{
  "name": "groq",
  "baseUrl": "https://api.groq.com/openai/v1",
  "model": "openai/gpt-oss-120b",
  "apiKeyRef": "GROQ_API_KEY"
}
```

- `name`: the writer's name the site shows beside a summary.
- `baseUrl` and `model`: where to send the request, and which model.
- `apiKeyRef`: the name of the environment variable or secret that holds
  the key. The key itself is never stored in the settings.

A chain whose providers all lack their key is skipped, and the desk's
Settings tab says so.

## The default chains

A new installation starts with these:

- **Grouping**: Workers AI `@cf/openai/gpt-oss-120b`, then Groq
  `openai/gpt-oss-120b`, then DeepSeek `deepseek-flash`.
- **Summaries**: Gemini `gemini-flash-lite-latest`, then DeepSeek
  `deepseek-flash`, then Groq `openai/gpt-oss-120b`.

Workers AI needs no key on Cloudflare, where it runs through the Worker's
own binding; on your machine it is left out. The others read their keys
from `GROQ_API_KEY`, `GEMINI_API_KEY` and `DEEPSEEK_API_KEY`. Set any of
them and that provider joins its chains. With no key at all, a local
instance calls no model: you get echoes, but no topics or waves.

Free tiers change often; check each provider's console before relying on
one. "Use the default model chains" in the desk's Settings tab puts these
chains back.

## Keys

On your machine, set the key in the environment the program starts with,
or type it in first-run setup, which keeps it in `keys.env` in the data
folder. On Cloudflare, set it as a secret of the pipeline Worker:

```sh
(cd apps/pipeline && bun x --bun wrangler secret put GROQ_API_KEY)
```

A key goes only to its own provider's address, so a desk editor cannot
send it elsewhere by changing a chain. To use a provider other than the
four above, set `BD_PROVIDER_KEYS` where the instance runs, as
`NAME=host` pairs separated by commas, for example
`BD_PROVIDER_KEYS=OPENROUTER_API_KEY=openrouter.ai`.

## Your own agent, on your machine

The local program can start a small bridge that answers each model call by
running an agent command line once, with its tools turned off. It costs no
API quota and needs no key. For Claude Code:

```sh
BD_BRIDGE_COMMAND='["claude","--print","--tools","","--strict-mcp-config","--setting-sources","","--disable-slash-commands","--no-session-persistence"]' ./breaker-delta
```

The program refuses a `claude` command without those flags, and warns for
any other command, which it cannot check. The log then says
`model bridge http://127.0.0.1:8789/v1`. Put the bridge first in both
chains, in the desk's Settings tab:

```json
[
  {
    "name": "bridge",
    "baseUrl": "http://127.0.0.1:8789/v1",
    "model": "local-agent"
  }
]
```

A bridge call running longer than 120 seconds is stopped
(`BD_BRIDGE_TIMEOUT_SECONDS`). The agent sees only the variables the
program passes it; `BD_BRIDGE_ENV` names more, comma-separated.

## Your agent for a hosted instance

A Cloudflare instance can hand its summaries to your machine: the job
queue. Put `{ "name": "local-agent", "baseUrl": "queue://local", "model":
"local" }` first in `summarizeProviders`, set the secret `BD_JOBS_TOKEN`
on the pipeline Worker, and run `bun run jobs` from a clone on your
machine, with the same token, the pipeline's address
(`BD_JOBS_URL`) and the bridge command in its environment, and a Cloudflare
Access service token (`BD_JOBS_ACCESS_ID`, `BD_JOBS_ACCESS_SECRET`) if the
pipeline is behind Access. Your machine asks for jobs; the hosted
pipeline never calls it. A job nobody answers within 30 minutes by
default (setting `queueFallbackMinutes`) goes to the rest of the chain.
Check your agent provider's terms before using a personal subscription
this way.

The same queue can also place new echoes in topics. Put the same entry
first in `assignProviders` too, and `bun run jobs` answers both kinds of
job. With the queue first in both chains, the hosted instance calls no
model API while your machine keeps up. The cost is time: an echo is placed
one run later than by a hosted model, so a wave forms one run later.

On a Mac, `sh apps/local/launchd/install.sh` installs `bun run jobs` as a
LaunchAgent. It starts at login and restarts if it stops. Put the
variables in `~/.config/bd/jobs.env` (`chmod 600`, outside the clone)
first; the script checks the file, runs one poll, then starts the agent.
Its log is `~/Library/Logs/bd-jobs.log`, and
`sh apps/local/launchd/install.sh uninstall` removes it. While the Mac
sleeps, jobs go to the rest of the chains after `queueFallbackMinutes`.
