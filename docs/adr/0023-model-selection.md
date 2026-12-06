# 0023 Model selection: the default assign and summarize chains

Date: 2026-12-06. Status: proposed (agent, #52); the owner accepts it by
merging.
Builds on 0005 (ordered provider chains) and 0019 (what the agent may read
and do on Cloudflare). Supersedes the sentence "No provider is built in" of
0005. Issue #52.

## Goal

#52 asks to run the candidate models through the eval, set the default
chains for assign and summarize, and record the choice. The owner decided
on 2026-12-06 that:

- the selection rests on the committed synthetic cases only (#51, the
  human-labelled set, is dropped), so no agreement count from labelled real
  echoes is recorded;
- the Chinese and Japanese spot-check is done by a tool-less model call,
  not by the coding session, which must not read model answers
  (invariant 6), and its verdict is recorded here;
- the chosen chains become the defaults of `assignProviders` and
  `summarizeProviders` in `@bd/contracts`, so the official instance needs
  no hand-written settings row (#54);
- the keys reach the eval only through the `evals` workflow's secrets.

## Who decided what

Marked per lesson L16.

| Value | Decided by |
| --- | --- |
| Synthetic cases only; no agreement count | owner, 2026-12-06 (#51 option 3) |
| The spot-check is a tool-less model call; verdict recorded here | owner, 2026-12-06 |
| The chosen chains are the defaults in `@bd/contracts` | owner, 2026-12-06 |
| The candidates, the review chain, `spacingMs` 6000 | agent's proposal |
| The chains below | agent's proposal, from the numbers below |
| A chain whose providers all lack their key is skipped, as an empty one | agent's proposal |
| Workers AI is not measured and not in the defaults | agent's proposal |

## How it was measured

The `evals` workflow on PR #393, head `2543cf2`, ran `scripts/eval.ts` over
the committed cases (7 assign, 6 summarize) with the keys from the `evals`
environment. Besides the two chains, each provider in `candidates` of
`evals/providers.json` ran alone, as a chain of one, on both tasks
(`evals/README.md`, "Model selection"). Requests to one host were spaced
6 seconds apart (`spacingMs`). Only counts, failure kinds and case ids left
the run.

## Numbers

Each candidate alone. Contract: answers that fit the task's contract, of
the cases. Citations, languages and publishable count answered cases.

| Candidate | Model | Task | Contract | Citations | Languages | Publishable | Repaired | zh readable | ja readable | Unanswered |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| groq | `openai/gpt-oss-120b` | assign | 7/7 | 47/47 | - | - | 0/7 | - | - | none |
| groq | `openai/gpt-oss-120b` | summarize | 3/6 | 3/3 | 3/3 | 3/3 | 0/3 | 1/2 | 3/3 | `http-429` 3 |
| groq | `llama-3.3-70b-versatile` | assign | 0/7 | 0/47 | - | - | 0/0 | - | - | `http-404` 7 |
| groq | `llama-3.3-70b-versatile` | summarize | 0/6 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | `http-404` 6 |
| gemini | `gemini-flash-lite-latest` | assign | 7/7 | 47/47 | - | - | 1/7 | - | - | none |
| gemini | `gemini-flash-lite-latest` | summarize | 6/6 | 6/6 | 6/6 | 6/6 | 0/6 | 5/5 | 4/6 | none |
| gemini | `gemini-flash-latest` | assign | 2/7 | 7/47 | - | - | 0/2 | - | - | `http-429` 5 |
| gemini | `gemini-flash-latest` | summarize | 0/6 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | `http-429` 6 |

The chains as configured (the chosen defaults below):

| Chain | Task | Contract | Citations | Languages | Publishable | Fallback | Answered by |
| --- | --- | --- | --- | --- | --- | --- | --- |
| groq `openai/gpt-oss-120b`, gemini `gemini-flash-lite-latest` | assign | 7/7 | 47/47 | - | - | 0/7 | groq 7 |
| gemini `gemini-flash-lite-latest`, groq `openai/gpt-oss-120b` | summarize | 6/6 | 6/6 | 6/6 | 6/6 | 0/6 | gemini 6 |

What the failures mean:

- `llama-3.3-70b-versatile` answered `http-404` to every request: Groq no
  longer serves it under that name. It stays in `candidates` as the record
  of this run; it is not a choice.
- `gemini-flash-latest` answered `http-429` to most requests: the free
  tier's limit for that model was used up, partly by this run's own
  spot-check, which tries it first. It could not be judged; it is not in
  the defaults. A paid key, or a later run, can measure it again.
- groq `openai/gpt-oss-120b` answered `http-429` to half of the summarize
  cases after it had answered all the assign cases: Groq's per-minute token
  limit. Its answers all passed. #55 measures the limits on the official
  instance.

## The Chinese and Japanese spot-check

- Spot-check, as the owner decided: every Chinese (zh) and Japanese (ja)
  summary text went to a tool-less model call with a fixed prompt
  (`review-v1`, `scripts/eval-review.ts`), the review chain gemini
  `gemini-flash-latest` then groq `openai/gpt-oss-120b`. It answers only
  readable or one problem kind. The coding session saw the counts, never a
  text. Verdict for the chosen summarize model, gemini
  `gemini-flash-lite-latest`: Chinese 5/5 readable; Japanese 4/6 readable,
  one ungrammatical and one unnatural. For groq `openai/gpt-oss-120b`:
  Chinese 1/2 readable (one unnatural), Japanese 3/3 readable.
- **Verdict:** Chinese is good enough to ship. Japanese is acceptable but
  weaker: a third of the texts read as unnatural or have a grammar slip.
  That is a prompt matter, not a reason to change models, since the other
  candidate scored no better on Chinese and had too few answers to judge.
  The summarize prompt's Japanese is a follow-up issue, measured by this
  same spot-check.
- The reviewer is itself a model, and on the free tier its first provider
  was often rate-limited, so the fallback (groq) gave many verdicts. A model
  judging its own family's text may be lenient. The owner can still read
  the texts on the local site (`docs/local-mode.md`).

## Decision

1. **Assign:** groq `openai/gpt-oss-120b`, then gemini
   `gemini-flash-lite-latest`. Both answered 7/7 with every echo placed;
   groq needed no repair, gemini one.
2. **Summarize:** gemini `gemini-flash-lite-latest`, then groq
   `openai/gpt-oss-120b`. Gemini answered 6/6, all publishable, with the
   better Chinese; groq is the fallback when Gemini's free limit runs out.
   The two tasks lead with different providers, so one provider's daily
   limit does not stop both.
3. These are the defaults of `assignProviders` and `summarizeProviders` in
   `@bd/contracts` (`DEFAULT_ASSIGN_PROVIDERS`,
   `DEFAULT_SUMMARIZE_PROVIDERS`). Each names its key by `apiKeyRef`
   (`GROQ_API_KEY`, `GEMINI_API_KEY`); no key is ever stored.
4. **A chain whose providers all lack their key is skipped**, as an empty
   chain always was (`runModel`). Before this, a configured chain with no
   key made every call fail so the work waited; with chains shipped as
   defaults, a chain no longer means someone set it up, and an installation
   without keys must run as one without a model. The work still waits:
   assign takes every echo still without a topic, and a skipped summarize
   leaves its waves due.
5. **Workers AI** (`@cf/openai/gpt-oss-120b`), first in the hosted assign
   chain of `docs/providers.md`, is not measured and not in the defaults:
   its base URL holds the account id, which neither the eval nor a default
   can know. It serves the same model as groq `openai/gpt-oss-120b`. An
   installation adds it in the desk's Settings.
6. **Local mode** keeps the bridge (ADR 0005): `docs/local-mode.md` puts it
   first in the chains. With the defaults and no keys, a local run calls no
   model, as before.

## Consequences

- A fresh database seeds the default chains, so the official instance
  needs only its secrets (`GROQ_API_KEY`, `GEMINI_API_KEY`) and no settings
  row written by hand (#54). An instance whose settings row was stored
  before this change keeps its stored chains; the desk's Settings changes
  them.
- The site decides whether summaries are written from the settings alone
  (`summariesEnabled`, the topic page's `no_writer`). With non-empty
  default chains and no keys, a topic page says its summary is pending
  instead of "this site does not write summaries". #90 reads whether the
  last run's summarize step had a model and fixes that.
- `evals/providers.json` keeps the chains in step with these defaults, plus
  the candidates and the review chain. A later model change runs the same
  eval and amends this record.

## Shapes considered

- **Measure on frozen real cases.** Dropped with #51 by the owner.
- **The owner reads the zh/ja texts.** Replaced by the tool-less spot-check
  by the owner's decision; the texts stay readable on the local site.
- **Put Workers AI in the defaults with an account-id placeholder.** The
  provider schema takes a URL; a placeholder would need a resolver in the
  pipeline and would fail the eval. Left to Settings.
- **Keep "configured but keyless fails".** It would make every keyless
  installation fail assign on every run once defaults ship.
