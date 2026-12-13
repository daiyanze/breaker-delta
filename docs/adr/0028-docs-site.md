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
| The docs ship with each release, and a docs fix can ship alone, without a release (section 6, amended) | owner, 2026-12-11 (project thread, answer on #568) |
| All three languages, English the source (section 4) | owner, 2026-12-11 (project thread, answer on #568) |
| Pages parsed from Markdown by a script into data the app renders, not at run time (section 3, amended) | agent, #561 |
| The three-column layout of open-source docs sites (amendment of 2026-12-13) | owner, 2026-12-13 (project thread: "方案可行 继续", on the agent's recommended mix of the mockups) |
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
   (title, summary, updated, order, and `nav` for a page the masthead lists). They are bundled into the app as text when it
   is built, so the Worker reads no file and binds no bucket. A page is
   parsed to a syntax tree (mdast, with GFM tables) and each node rendered
   as a Preact element, so text is escaped by the renderer and HTML written
   in a page is not rendered. Amended in #561: the parse runs in a script,
   `apps/docs/scripts/generate-content.ts`, which writes the pages as data
   into `apps/docs/src/core/content.gen.ts` (a test fails when it is
   stale), so the Worker runs no Markdown parser and the app imports no
   parser; Markdown the page component cannot show yet fails the script by
   file and line instead of being dropped. Either way, `dangerouslySetInnerHTML` stays in `Document`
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
   edge for an hour.
   Amended in #561 (owner, 2026-12-11: "跟着 release 一起上线。同时如果文档有问题，
   我们也可以单独只发文档"): `docs.yml` also deploys `bd-docs` from
   `develop` when a push changes the docs' text, but only while every
   unreleased commit that changes it changes nothing else
   (`apps/docs/scripts/docs-only.ts`). A docs fix then ships at once; a
   feature documented in its own PR holds the docs back until its
   release, so the docs never describe what production does not run. It
   runs in a GitHub environment `docs` that allows `develop` only.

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

   Amendment (#564, 2026-12-11): the landing page has no settings table
   (0026), so it links to `https://doc.breakerdelta.com` from a constant
   in `apps/landing/src/core/links.ts`, as it does the repository. Only
   an instance's footer reads `docsUrl`.

## Amendment of 2026-12-13: three columns

The owner found the docs hard to use (2026-12-12): the masthead listed
three pages, so the others were reachable only from links; the title filled
the first screen; a long page (Cloudflare, about 6,000 px) had no way to
jump to a step. He asked for the layout of open-source docs sites. From
mockups after Starlight, Docusaurus, VitePress, Stripe and Cloudflare's
docs (`design/system/components/DocsPage`), he took the agent's
recommendation: the standard three columns, in Tide Paper.

- A page is a `DocsPage` (`packages/ui`): every page in groups on the left,
  the page in the middle (its group, title, summary, date, sections each
  under its own heading, links to the previous and next page), its own
  contents on the right. The side columns stay in view while the text
  scrolls. Below 1200px (`THREE_COLUMNS_FROM`, the front page's three-column
  width, which only these two may name) the contents fold above the text; below 960px the
  list of pages does too. No script.
- The masthead is the site's one-row `bar`, with no navigation: the pages
  are listed beside the text.
- Every page names its group in its front matter (`group`: `start`,
  `reading`, `self-hosting`, `operating`, `reference`; the English page's counts) and
  its place in the group (`order`). `nav` is now the page's name in the
  list when that is not its title. Section 3's "`nav` for a page the
  masthead lists" no longer holds.
- The first page leads with cards, one per page to start from, named by
  the English page's front matter (`cards: reading running ...`), each the
  page's title and summary. A page may hold tables (GFM), so it can compare
  where an instance runs (#606's follow-up).
- A code block has a copy button. A note is GitHub's alert syntax
  (`> [!NOTE]`, `> [!TIP]`, `> [!WARNING]`) over paragraphs; a warning is
  set apart (the Cloudflare page's Workers Paid plan). A page whose
  sections are numbered ("1. Get the code") shows its steps as a row of
  links under its header, as Stripe's and Cloudflare's deploy guides do.
- Search is a page, `/search?q=` (under the language's prefix), with a
  box over the list of pages on every page. The Worker already holds the
  pages, so it searches them on each request: a section matches when it
  holds every word of the query, case ignored. No index to build, no
  script, no other service.
- The contents mark the section being read as the text scrolls (an
  island; without JavaScript nothing is marked).
- A fifth group, reference, holds the read API, how a run works and the
  rules the code keeps, and short answers to common questions.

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
