# Evidence: mail-package

**pass** · 8 of 8 checks pass · head 30d37e99 · plan 1e459e4 · lock d1d9d0e13f91
2026-12-05T07:59:07.262Z · onus 0.10.0 · node v26.7.0 · runtime unknown · model unknown

## No check proves these

- not covered: Build the UI foundation that ADR 0020 decides, so every page, desk tab, email and share card is made from one package. (the goal, not a deliverable)
- not verified: Values come from `@bd/ui/tokens` as literals (light theme, inline styles). (check 1 proves no `var(` and font stacks ending in a generic family; no check proves each colour or size equals a token's light value)
- not covered: the pipeline picks the entry and passes it as `data`. (no pipeline code sends the confirm email yet; checks 6 and 7 pass the entry the same way, but nothing proves the pipeline does)
- not covered: Choose the React Email import that keeps the Worker bundle small (`react-email` 6 or `@react-email/render` with components) and record the size in the PR. (check 3 only needs a react-email or `@react-email/*` dependency; the choice and the PR text are not checked. Check 4 prints the dry-run bundle size for the writer to copy)
- not covered: the pipeline Worker's dry-run size, with the template imported, is in the PR. (PR text; check 4 proves the template is in the dry-run bundle and prints its size)
- not covered: #143 builds the three subscriber emails on this. (future work)
- not verified: The Cloudflare smoke run renders the template in the Workers runtime. Check 4 builds with `bun x --bun wrangler deploy --dry-run` and runs `scripts/cloudflare-smoke.ts` locally (miniflare and workerd from node_modules). It ran here with the network up; wrangler's dry-run and miniflare needed nothing remote, but it has not been run with the network cut off. It takes about 3 minutes.

## Request

> ## Why
> 
> Build the UI foundation that ADR 0020 decides, so every page, desk tab, email and share card is made from one package. The decision and its contracts are in [ADR 0020](https://github.com/daiyanze/breaker-delta/blob/develop/docs/adr/0020-ui-architecture.md); the plan is `docs/plans/ui-architecture.yaml` (`mail-package`).
> 
> ## What
> 
> ADR 0020, section 7. Create `packages/mail` (`@bd/mail`) with React
> and React Email, and the "confirm subscription" template as the
> first one. Values come from `@bd/ui/tokens` as literals (light
> theme, inline styles).
> 
> - Export `renderConfirm(data): Promise<{ html: string; text: string }>`.
>   Every piece of text the email shows comes in `data`; the template
>   holds none of its own.
> - `apps/pipeline/src/core/mail-strings.ts`: the string table for
>   emails, created here with the confirm email's keys, one entry per
>   language. Its languages are the default of the `languages` setting
>   in `@bd/contracts` (today `en`, `zh`, `ja`); the pipeline picks
>   the entry and passes it as `data`.
> - Every `.tsx` file starts with `/** @jsxImportSource react */`; the
>   pragma test of `ui-server-render` covers this package too.
>   `packages/mail` has a file named `tsconfig.json` extending the
>   base.
> - `check-deps`: a rule for `packages/mail/src`; only
>   `apps/pipeline` may import `@bd/mail`.
> - Choose the React Email import that keeps the Worker bundle small
>   (`react-email` 6 or `@react-email/render` with components) and
>   record the size in the PR.
> - `scripts/cloudflare-smoke.ts` renders the template in the Workers
>   runtime.
> 
> Protected path: `AGENTS.md` (architecture map gains `packages/mail`).
> Part of the check: `scripts/check-deps.ts`, `bun.lock`,
> `packages/mail/package.json` (`typecheck`) and
> `packages/mail/tsconfig.json`. #143 builds the three subscriber
> emails on this.
> 
> ## Acceptance criteria
> 
> - [ ] A test renders the template and finds no `var(` and no web font the text depends on.
> - [ ] A `check-deps` test shows `apps/web` importing `@bd/mail` is reported.
> - [ ] `bun run typecheck` passes with the template imported from the pipeline core, in the pipeline's three tsconfigs and in `apps/local`.
> - [ ] The Cloudflare smoke run renders the template in the Workers runtime and fails when the render throws; the pipeline Worker's dry-run size, with the template imported, is in the PR.
> - [ ] A test fails when a `package.json` under `apps/web` or `packages/ui` lists `react` or `react-dom`.
> - [ ] A test renders the template with a distinct marker string in every field of its data, and the visible text of the HTML and the whole of the text version consist of those markers only; a word written in the template itself fails it.
> - [ ] A test renders the template with each language's entry of `mail-strings.ts` and finds that entry's text in the output.
> - [ ] A test fails when a key of `apps/pipeline/src/core/mail-strings.ts` is missing for a language in the default of the `languages` setting; it is shown failing with one key removed.
> 
> ## Depends on
> 
> - #271

## Project tests: pass

`bun run check`

## Passed

### 1-no-var-no-web-font.mjs: pass

Before, at the lock (1):
```
FAIL: packages/mail/package.json does not exist: there is no @bd/mail package
```
Now (0):
```
PASS: renderConfirm in en, zh, ja has no var(, no @font-face, font link or font file, every font stack ends in a generic family; packages/mail's own tests (1 file(s)) pass
```

### 2-check-deps-mail.mjs: pass

Before, at the lock (1):
```
file:///Users/daiyanze/Documents/work/breaker-delta/scripts/check-deps.ts:333
const TS = new Bun.Transpiler({ loader: "ts" });
           ^

ReferenceError: Bun is not defined
    at file:///Users/daiyanze/Documents/work/breaker-delta/scripts/check-deps.ts:333:12
    at ModuleJob.run (node:internal/modules/esm/module_job:569:25)
    at async node:internal/modules/esm/loader:650:26
    at async file:///Users/daiyanze/Documents/work/breaker-delta/acceptance/mail-package/2-check-deps-mail.mjs:11:31

Node.js v26.7.0
```
Now (0):
```
PASS: check-deps reports @bd/mail imported from 8 non-pipeline areas (apps/web's included), allows it in the pipeline core, has a packages/mail/src rule; its test names the case and passes; the repository passes check-deps; AGENTS.md's architecture map names packages/mail
```

### 3-typecheck-with-template.mjs: pass

Before, at the lock (1):
```
FAIL: packages/mail/tsconfig.json does not exist
```
Now (0):
```
PASS: bun run typecheck passes; apps/pipeline/src/core/mail-strings.ts imports @bd/mail and the template is in the programs of apps/pipeline/tsconfig.json, apps/pipeline/tsconfig.cloudflare.json, apps/pipeline/tsconfig.bun.json, apps/local/tsconfig.json; packages/mail/tsconfig.json extends the base, package.json has typecheck and React Email, bun.lock has the workspace, 1 .tsx with the React pragma
```

### 4-cloudflare-smoke-renders.mjs: pass

Before, at the lock (1):
```
FAIL: packages/mail/src does not exist
```
Now (0):
```
PASS: the smoke run renders the template in workerd ("[cloudflare] PASS queries on D1: edition: stubs due within the window, and verdicts confirmed in it") and fails when renderConfirm throws there; pipeline dry-run bundle 2882093 bytes (packages/mail/src/index.ts mutated and restored)
```

### 5-no-react-in-web-or-ui.mjs: pass

Before, at the lock (1):
```
FAIL: no test file mentions react together with package.json
```
Now (0):
```
PASS: scripts/no-react.test.ts, scripts/check-deps.test.ts pass as the tree is and fail when react or react-dom is listed in apps/web/package.json or packages/ui/package.json (4 cases, restored)
```

### 6-markers-only.mjs: pass

Before, at the lock (1):
```
FAIL: packages/mail/package.json does not exist: there is no @bd/mail package
```
Now (0):
```
PASS: with a marker in each of 12 data fields, the HTML's visible text (9 markers) and the text version (9 markers) hold no letter or digit besides the markers
```

### 7-each-language.mjs: pass

Before, at the lock (1):
```
FAIL: packages/mail/package.json does not exist: there is no @bd/mail package
```
Now (0):
```
PASS: rendered with each language's entry of mail-strings.ts, its text is in the output (en 7 fields, zh 7 fields, ja 7 fields)
```

### 8-missing-key-fails.mjs: pass

Before, at the lock (1):
```
FAIL: apps/pipeline/src/core/mail-strings.ts does not exist
```
Now (0):
```
PASS: apps/pipeline/src/core/mail-strings.test.ts pass as the tree is and fail with "subject" removed from ja, and with a language added to the default of the languages setting
```
