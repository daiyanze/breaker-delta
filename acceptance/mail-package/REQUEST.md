## Why

Build the UI foundation that ADR 0020 decides, so every page, desk tab, email and share card is made from one package. The decision and its contracts are in [ADR 0020](https://github.com/daiyanze/breaker-delta/blob/develop/docs/adr/0020-ui-architecture.md); the plan is `docs/plans/ui-architecture.yaml` (`mail-package`).

## What

ADR 0020, section 7. Create `packages/mail` (`@bd/mail`) with React
and React Email, and the "confirm subscription" template as the
first one. Values come from `@bd/ui/tokens` as literals (light
theme, inline styles).

- Export `renderConfirm(data): Promise<{ html: string; text: string }>`.
  Every piece of text the email shows comes in `data`; the template
  holds none of its own.
- `apps/pipeline/src/core/mail-strings.ts`: the string table for
  emails, created here with the confirm email's keys, one entry per
  language. Its languages are the default of the `languages` setting
  in `@bd/contracts` (today `en`, `zh`, `ja`); the pipeline picks
  the entry and passes it as `data`.
- Every `.tsx` file starts with `/** @jsxImportSource react */`; the
  pragma test of `ui-server-render` covers this package too.
  `packages/mail` has a file named `tsconfig.json` extending the
  base.
- `check-deps`: a rule for `packages/mail/src`; only
  `apps/pipeline` may import `@bd/mail`.
- Choose the React Email import that keeps the Worker bundle small
  (`react-email` 6 or `@react-email/render` with components) and
  record the size in the PR.
- `scripts/cloudflare-smoke.ts` renders the template in the Workers
  runtime.

Protected path: `AGENTS.md` (architecture map gains `packages/mail`).
Part of the check: `scripts/check-deps.ts`, `bun.lock`,
`packages/mail/package.json` (`typecheck`) and
`packages/mail/tsconfig.json`. #143 builds the three subscriber
emails on this.

## Acceptance criteria

- [ ] A test renders the template and finds no `var(` and no web font the text depends on.
- [ ] A `check-deps` test shows `apps/web` importing `@bd/mail` is reported.
- [ ] `bun run typecheck` passes with the template imported from the pipeline core, in the pipeline's three tsconfigs and in `apps/local`.
- [ ] The Cloudflare smoke run renders the template in the Workers runtime and fails when the render throws; the pipeline Worker's dry-run size, with the template imported, is in the PR.
- [ ] A test fails when a `package.json` under `apps/web` or `packages/ui` lists `react` or `react-dom`.
- [ ] A test renders the template with a distinct marker string in every field of its data, and the visible text of the HTML and the whole of the text version consist of those markers only; a word written in the template itself fails it.
- [ ] A test renders the template with each language's entry of `mail-strings.ts` and finds that entry's text in the output.
- [ ] A test fails when a key of `apps/pipeline/src/core/mail-strings.ts` is missing for a language in the default of the `languages` setting; it is shown failing with one key removed.

## Depends on

- #271
