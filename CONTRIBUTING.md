# Contributing

Thanks for helping. This page is the short version; the rules in full are in
[AGENTS.md](AGENTS.md), and the working method is in
[docs/development.md](docs/development.md). They apply to people and coding
agents alike.

## Set up

You need git and [Bun](https://bun.sh). The [Quickstart](README.md#quickstart)
runs the whole site on your machine with no cloud account:

```sh
bun install
bun run local
```

`READ_SOURCE=fixtures bun run local` shows the site on sample data, and
[docs/local-mode.md](docs/local-mode.md) covers the settings, models and
what to do when something is wrong.

## Make a change

1. Open an issue first for anything larger than a small fix, so the change
   can be agreed before you write it.
2. Branch from `develop`. Pull requests go to `develop`; nothing is pushed
   to it directly.
3. Keep one concern per pull request, and include tests. A rule in
   `packages/core` always comes with a test.
4. Run the checks before you push:

   ```sh
   bun run check     # typecheck, lint, tests, dependency and UI rules
   bun run format    # apply formatting
   ```

5. If you changed what the site looks like, run `bun run ui:screens` (after
   `bun run ui:browser` once) and say in the pull request which pages change.

CI runs the same `check` on every pull request, and the owner reviews and
merges.

## Rules worth knowing first

- **Code decides.** Whether a topic is a wave, its height and its rank come
  from `packages/core`, never from a model.
- **Sources are referenced, never written.** Model output refers to echoes
  by ID; code maps IDs to URLs.
- **Append-only.** Published summaries, corrections and verdicts are new
  rows, never edits.
- **Single writer.** Only `apps/pipeline` writes the content database;
  `apps/web` only reads.
- **Settings, not constants.** Thresholds, intervals and budgets live in the
  `settings` table.
- **Migrations only add** tables, columns and indexes.
- **UI from the design system.** Components come from `packages/ui`, built
  on the Tide Paper tokens; no literal colours or sizes, no third-party
  component library.

Some paths need the owner's approval (`packages/core`, `packages/contracts`,
`evals`, `.github`, `AGENTS.md`, `docs/adr` and a few more); the list is in
[AGENTS.md](AGENTS.md#protected-paths-codeowners). A decision that changes
the architecture becomes a new record in [docs/adr](docs/adr).

## Never commit

Secrets, subscriber data, or the text of fetched articles: not in code,
test fixtures, logs, issues or pull request descriptions. Keep `.bd-data/`
out of the repository.

## Licence

By contributing you agree that:

1. Your contribution is licensed under the
   [Apache License 2.0](LICENSE), the licence of this repository.
2. In addition, you grant Yanze Dai, the project's owner, a perpetual,
   worldwide, non-exclusive, no-charge, royalty-free, irrevocable
   licence to reproduce, modify, distribute and sublicense your
   contribution, and to license it to others under any terms, including
   other open source licences and commercial licences. The owner may
   pass this licence on to a company that takes over the project.
3. You wrote the contribution yourself, or you have the right to submit
   it under these terms, including from your employer.

You keep the copyright in your contribution.

The name, the logo and the mascots are trademarks and are not covered by
the licence: see [TRADEMARKS.md](TRADEMARKS.md).
