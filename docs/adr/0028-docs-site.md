# 0028 A docs site for readers and operators at doc.breakerdelta.com

Date: 2026-12-11. Status: proposed (agent); the owner accepts it by merging.

## Goal

One place that explains how to use Breaker Delta: how to read a wave, its
height and the track record, and how to run, configure and deploy an
instance. Today that is spread over `README.md`, `docs/local-mode.md`,
`docs/settings.md`, `docs/providers.md` and `docs/deploy-cloudflare.md`,
written for contributors, and the only docs site, `docs.breakerdelta.com`,
still shows the old project's docs (section 7).

## Who decided what

Marked per lesson L16.

| Value | Decided by |
| --- | --- |
| A docs site explaining how to use Breaker Delta, at `doc.breakerdelta.com` | owner, 2026-12-11 (project thread, #560) |
| Everything else below | agent's proposal, not reviewed |

## Decision

1. **Two audiences, one site.** "Reading" pages for a reader of any
   instance (echoes, waves, height, rising and flat, the seven changes,
   the track record, editions, subscribing; #562) and "Running" pages for
   an operator (the downloaded executable, local mode, the desk, settings,
   models, deploying to Cloudflare; #563). It describes Breaker Delta as it
   is on `main`; it is not a development guide, which stays in `docs/`
   and `AGENTS.md`.

2. **`apps/docs`, its own Worker `bd-docs`, built like `apps/landing`
   (0026, section 2).** Not part of an instance: no database, no binding,
   no private data. Split as every app (0018): `src/core` renders a page
   from its path, `src/local` serves it on Bun (`bun run docs`, port
   `BD_DOCS_PORT`, default 8791; no wrangler), `src/cloudflare` is the
   Worker. Pages are Preact documents from `@bd/ui`, rendered with
   `renderDocument`, in Tide Paper (0015, 0020): the masthead's wordmark,
   a list of pages, the language and theme buttons and the footer, from
   components in `packages/ui` with states, a `SPEC.md` and a catalog
   entry. A third-party docs generator (VitePress, Starlight, Docusaurus)
   was considered and rejected: each brings its own theme and component
   set, which the UI rule forbids, and its own build toolchain beside Bun.

3. **Content is Markdown in the repository, rendered without raw HTML.**
   Pages live in `docs/guide/<lang>/<slug>.md` with a short front matter
   (title, section, order). They are bundled into the app as text when it
   is built, so the Worker reads no file and binds no bucket. A page is
   parsed to a syntax tree (mdast, with GFM tables) and each node rendered
   as a Preact element, so text is escaped by the renderer and HTML written
   in a page is not rendered: `dangerouslySetInnerHTML` stays in `Document`
   only, and `check-ui` needs no exception. Links between pages are
   relative (`[height](height.md)`) and checked by a test; a link to an
   instance's page names the official beat's address.

4. **Languages.** English, Chinese and Japanese, as the site: `/` and
   `/<slug>` English, `/zh/…` and `/ja/…` the others, with `hreflang`
   alternates, by the rule of the landing page (0026, section 6). English
   is written first and is the source of truth. A page not yet translated
   shows the English text under a line saying so, in the reader's
   language; it is never a 404.

5. **Facts come from the code.** A number a page states (the wave
   threshold, the 14-day review, a decay rate, a setting's default) is
   read from `@bd/contracts` when the page is built, by a placeholder such
   as `{{setting:reviewWindowDays}}`, or checked by a test against it,
   so a changed default cannot leave the docs wrong (lesson L42). A test
   fails when a key of the settings schema has no entry on the settings
   page.

6. **Hosting and deploys.** `deploy.yml` deploys `bd-docs` after
   `bd-landing`, so the docs ship with each release, describing what
   production runs. Its `wrangler.jsonc` has no route and no custom
   domain; the owner binds `doc.breakerdelta.com` (0026, section 14:
   the agent changes no setting of a live domain). Pages are cached at the
   edge for an hour. A docs-only deploy between releases is not provided:
   a docs fix waits for the next release, or the owner runs a release.

7. **The old site.** `docs.breakerdelta.com` is the Cloudflare Pages
   project `breaker-delta-docs`, which Cloudflare builds from this
   repository's `main` with the old project's build command. Since `main`
   became the 2.0 code that build fails, so the site stays on the old
   content (CLI commands, the Chrome extension, data repositories). At the
   cutover (#564) the owner stops that project building and redirects
   `docs.breakerdelta.com/*` to `https://doc.breakerdelta.com/` with a 301.

8. **Instances link to the docs from a setting.** The site's footer and
   the landing page link to the docs through a setting, `docsUrl`, empty
   by default, so a self-hosted instance shows no link to the official
   docs unless its operator sets one (invariant 9, as `beatsDirectory`
   in 0026, section 11). It is a contract change in its own issue (#564).

## Consequences

- `AGENTS.md`'s architecture map gets `apps/docs`, and its Commands
  `bun run docs`, in the PR that adds the app (#561), so it never names an
  app that does not exist.
- `check-deps` gets a rule for `apps/docs` (it may import `@bd/contracts`,
  `@bd/ui`, Preact and the Markdown parser; never `@bd/db`, `@bd/queries`,
  `@bd/judge`, `@bd/mail` or another app), and `check-ui` reads
  `apps/docs/src` as it reads `apps/landing/src`.
- The production deploy job deploys four Workers. The first deploy of
  `bd-docs` is the owner's by hand, as for each new Worker
  (`docs/deploy-cloudflare.md`).
- Usage text moves out of the contributor files into the guide as #563
  writes it; each fact keeps one home, and the contributor files link to
  the guide.
