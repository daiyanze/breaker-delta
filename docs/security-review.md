# Security review before launch (M6-02)

Date: 2026-12-06. Scope: issue #97, "secrets, permissions, rate limits,
admin protection, workflows in the public repository". Reviewed at
`develop` at 56751d46, plus the repository's hosted GitHub settings as `gh api` reports them. This review
covered no Cloudflare dashboard settings and no production data (ADR 0019).

Every finding is closed by a pull request or an issue, listed in
[Findings](#findings). What was checked and found right is under each
area, so the next review can start from it.

## Secrets

Where each secret lives and who can read it:

| Name | Where | Read by |
| --- | --- | --- |
| `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | GitHub environments `production` and `preview` (a different token in each); the agent's own token in the keychain (ADR 0019) | `deploy.yml`; `preview.yml`; `scripts/cf.sh` |
| `CF_ACCESS_CLIENT_ID`, `CF_ACCESS_CLIENT_SECRET` | GitHub environment `preview` | nothing since #406 made previews public; they can be deleted |
| `GROQ_API_KEY`, `GEMINI_API_KEY`, `DEEPSEEK_API_KEY` | GitHub environment `evals`; Worker secrets of `bd-pipeline` | `evals.yml`; the judge |
| `CF_AI_TOKEN`, `CF_ACCOUNT_ID` | GitHub environment `evals` only, for Workers AI's HTTP stand-in (#447); the pipeline reaches Workers AI through its `AI` binding and needs no token, so a `CF_AI_TOKEN` Worker secret can be deleted | `evals.yml` (`scripts/eval.ts`) |
| `ANTHROPIC_API_KEY` (`CLAUDE_CODE_OAUTH_TOKEN` as a commented-out alternative) | meant as a repository secret; **not set** (finding 12) | `claude-implement.yml`, `claude-review.yml` |
| `REPORT_TOKEN` | meant as a repository secret (**not set**, finding 12); Worker secret of `bd-pipeline` | `self-check.yml`; `/__report` |
| `PROBE_TOKEN` | Worker secret of `bd-pipeline` | `/__probe`, `/__tick` |
| `BD_JOBS_TOKEN` | Worker secret of `bd-pipeline`, and the environment of `bun run jobs` on the owner's machine, never the repository folder or a coding agent's environment (ADR 0025) | `/__jobs` |
| `DESK_PASSWORD`, `DESK_PROXY_SECRET` | Worker secrets of `bd-web`, or the local environment | the desk gate |
| `GITHUB_TOKEN` | issued per job | every workflow, scoped by its `permissions` |

Checked and right:

- No secret value is in the repository or its history. A scan of every
  tracked file and of `git log -p` for provider key shapes (Groq, Google,
  OpenAI style, GitHub tokens, private keys) found only the placeholder
  keys in `scripts/eval-cases.test.ts`, which test the scrubber.
- GitHub secret scanning and push protection are on.
- The repository has no Actions secrets or variables set (`gh api .../actions/secrets`: total 0), so the jobs that read repository secrets cannot do their work (finding 12).
- `.dev.vars` and `.bd-data/` are ignored. `.env` was not (finding 3).
- `/__report` compares its token in constant time (`token.ts`), and an
  unset token makes the route not exist. `/__probe` and `/__tick` did not
  use that check (finding 1).
- The preview smoke test keeps the Access token out of its error output
  (#401), and `verify-local get` prints no real page (invariant 6).

## Permissions

- Every workflow sets top-level `permissions`, and the repository's
  default workflow token is read-only. Actions cannot approve pull
  requests.
- Write permissions, and why each job needs them: `release.yml`
  (`contents: write` on its publish job only, to create the release);
  `claude-implement.yml` (`contents`, `pull-requests`, `issues: write`, to
  push a branch and open a PR); `preview.yml`, `evals.yml`,
  `claude-review.yml` (`pull-requests: write`, to comment); `self-check.yml`
  (`issues: write`, to open the weekly report issue).
- `production` requires the owner's review and has a branch policy. The
  agent never approves it (AGENTS.md). But the agent works under the
  owner's GitHub account, the owner is the only reviewer and
  `prevent_self_review` is off, so only that instruction stops it
  (finding 11).
- `evals` and `preview` have no branch policy or reviewers. The owner is
  the only collaborator, and each job checks that the PR comes from this
  repository and from the owner, so this is not open today (finding 8).
- The agent's Cloudflare token is scoped by ADR 0019, and its data rules
  keep production content out of the agent's session.

## Rate limits

- The public API (`/api/v1`) answers GET and HEAD only and returns 429
  past the `apiRateLimit` setting per client (`CF-Connecting-IP`).
- The limiter counts in memory, per Worker isolate, so on Cloudflare a
  client gets the budget once per isolate. `/search` and pages have no
  limit; most pages come from the cache (#35) (finding 6).
- Desk password sign-in pauses after `deskSignInTries` failures for
  `deskSignInPauseMinutes`. Each attempt is written before it is judged,
  so parallel attempts cannot get around the count (`apps/pipeline/src/core/desk.ts`).
- Model calls are bounded by the summary budget and run interval settings
  (#55 measures them).

## Admin protection (the desk)

- `/admin` passes the gate (`apps/web/src/core/desk/gate.ts`) before any
  page or action. There are four methods, all configured, none hard-wired
  (ADR 0011):
  - `local`: only a loopback socket with a loopback Host and no forwarding
    header. On Cloudflare there is no socket address, so the default
    method lets nobody in.
  - `password`: a signed, HTTP-only, same-site session cookie.
  - `access`: a verified Cloudflare Access token, and the email must be on
    `DESK_EDITORS`.
  - `proxy`: the shared secret compared in constant time, and the user
    must be on `DESK_EDITORS`.
- A configuration the site cannot use opens the desk to nobody.
- Desk writes check that `Origin` equals the request's origin (CSRF). Desk
  pages send `Cache-Control: no-store` and `X-Frame-Options: DENY`.
- Every desk write goes to `bd-pipeline` over a service binding, not a
  route, and is audited in `desk_audit` (ADR 0010). `bd-web` never binds
  the private database (invariant 7).
- The public pages sent no baseline security headers (finding 2) and no
  Content-Security-Policy (finding 7).
- A desk editor can change the provider chains on `/admin/settings`: any
  `baseUrl`, and an `apiKeyRef` naming any Worker variable, which the next
  run sends as a Bearer token to that URL. So one editor account can read
  every secret (finding 10).

## Workflows in the public repository

There are twelve workflows: `ci.yml`, `claude-implement.yml`,
`claude-review.yml`, `deploy.yml`, `evals.yml`, `preview.yml`,
`quickstart.yml`, `release.yml`, `screens-nightly.yml`, `screens.yml`,
`self-check.yml`, `spike-local.yml`.

- None uses `pull_request_target` or `workflow_run`, so a fork's PR runs
  with no secrets and a read-only token.
- Jobs that hold secrets (`preview.yml`, `evals.yml`) run only for a PR
  from this repository opened by the owner. The Claude workflows also
  need a repository variable to be on and the owner as actor and sender.
- `deploy.yml` runs on pushes to `develop` only, in the `production`
  environment.
- No workflow puts an event's free text (a title, a body, a comment) into
  a shell line. Values are passed through `env`.
- `claude-implement.yml` checks only who triggers it. An issue body that
  anyone can write reaches a session with `contents: write`. It is off
  today (no variable, no key) (finding 12).
- Actions settings allow any action and do not require SHA pinning
  (finding 12).
- Third-party actions were referenced by tag, not commit, except in
  `self-check.yml` and the Claude action (finding 4).
- `preview.yml` chose the comment to edit by its marker alone (finding 5).
- Production had not been deployed since 2026-11-22, so Cloudflare Access
  on `bd-web` and the provider secrets are still to do (finding 9).

## Findings

| # | Finding | Severity | Closed by |
| --- | --- | --- | --- |
| 1 | `/__probe` and `/__tick` compared the bearer token with `===`, which leaks timing | low | #408 |
| 2 | No `X-Content-Type-Options`, `Referrer-Policy` or `X-Frame-Options` on public pages | low | #408 |
| 3 | `.env` not ignored, though Bun loads it, so a key put there could be committed | low | #408 |
| 4 | Actions referenced by movable tags in jobs that hold Cloudflare tokens, provider keys or write permissions | medium | #409 |
| 5 | `preview.yml` edited the first comment carrying its marker, whoever posted it | low | #409 |
| 6 | The API rate limit is per isolate, and `/search` has none | medium | #410 |
| 7 | No Content-Security-Policy | low | #411 |
| 8 | Dependabot security updates off; `evals` and `preview` environments open to any branch's workflow | low | #412 |
| 9 | Production not deployed since 2026-11-22: Access on `bd-web` and the provider secrets are still to do before the site is public | medium | #54 |
| 10 | A desk editor can send any Worker secret to any URL through a provider's `baseUrl` and `apiKeyRef` | high | #414 |
| 11 | The agent uses the owner's GitHub account, so the `production` review and the owner-only checks on `evals` and `preview` rest on an instruction | medium | #412 |
| 12 | No repository secrets set (self-check and Claude workflows cannot run); `claude-implement.yml` would feed public issue text to a session with `contents: write`; SHA pinning not required in Actions settings | low | #412 |
