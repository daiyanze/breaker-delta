# 0026 A landing page on the root domain; the site moves to a beat subdomain

Date: 2026-12-09. Status: proposed (agent); the owner accepts it by merging.
Amends 0015: its line "There is no separate landing page. `/` is the
English front page" no longer holds for the official instance (section 1).
The rest of 0015 stands, including "edition" as the display name of one
run's time slot.

## Goal

`breakerdelta.com` introduces the product and lists its beats, the topic
verticals, and sends readers into one. Each beat is its own site on its own
subdomain. The site that exists today (`apps/web`, Worker `bd-web`) is the
first beat, AI and tech, at `ai-tech.breakerdelta.com`. More beats will
follow, one subdomain each.

## Who decided what

Marked per lesson L16.

| Value | Decided by |
| --- | --- |
| A landing page on the root domain; the site moves to `ai-tech.breakerdelta.com`; one subdomain per future beat | owner, 2026-12-09 |
| The landing page's sections, top to bottom, and its boards in `design/landing/` | owner, 2026-12-09 (task brief) |
| A separate app and Worker, no database; live numbers over a service binding to the beat's read API, hidden when unavailable; local mode on Bun without wrangler | owner's proposal, 2026-12-09, checked by the agent (section 2) |
| A vertical is a **beat** in English, 版面 in Chinese | owner, 2026-12-09 (answer 1: "同意") |
| No placeholder card for a beat not yet live | owner, 2026-12-09 (answer 2) |
| The subscribe form subscribes to the only beat; with two or more, the reader chooses | owner, 2026-12-09 (answer 3) |
| Old paths on the root domain are redirected to the beat | owner, 2026-12-09 (answer 4) |
| A beat is 版 in Japanese; the zh/ja landing strings as drafted | owner, 2026-12-10 (#509: "都同意") |
| `bun run landing`, a command of its own, not part of `bun run local` (section 13) | agent's amendment, #479; the owner merged it, 2026-12-09 |
| On a phone too narrow for both, the tools go under the wordmark (section 8) | owner, 2026-12-10 (#510: "都同意") |
| A non-GET to an old path answers 308 (section 10) | owner, 2026-12-10 (#507: "308可以") |
| In the dark theme the first screen's lighthouse follows the theme, a night scene (section 7) | owner, 2026-12-10 (#512: "a 变成夜景") |
| Everything else below | agent's proposal, not reviewed |

## Decision

1. **Two kinds of site.** The landing page is the official brand's page and
   is not part of what a self-hoster runs. A beat is an ordinary Breaker
   Delta instance (`apps/web` with `apps/pipeline`). A self-hosted instance
   has no landing page and still serves its front page at `/`, as 0015 says;
   nothing in `apps/web` depends on a landing page existing.

2. **`apps/landing`, its own Worker `bd-landing`.** Split like the other apps
   (0018): `src/core` (ports and Web APIs only), `src/local` (Bun),
   `src/cloudflare`. Pages are Preact documents built from `@bd/ui` and
   rendered with its `renderDocument`; values come from
   `design/system/tokens.json` through `@bd/ui/tokens`. It binds no
   database, no bucket and no private data. Routing on host inside `bd-web`
   was considered and rejected: the landing page is not an instance's
   concern, and `bd-web` keys its cache, hreflang and share cards by origin,
   so a second host inside it would touch all three.
   - `check-deps` gets rules for `apps/landing`: it may import
     `@bd/contracts` (the read schemas, to parse what the API returns),
     `zod` (the beat list is checked when it loads, #480), Preact and
     `@bd/ui` (`runtime`, `primitives`, `patterns`, `styles`, `build`); never
     `@bd/db`, `@bd/queries`, `@bd/judge`, `@bd/mail` or another app.
   - `check-ui` reads `apps/landing/src` as it reads `apps/web/src`.
   - New components go into `packages/ui` with a states file, a `SPEC.md`
     and a catalog entry, as every component does (0020, section 12).

3. **The beats are a list in the landing app's configuration.** Each entry:
   a slug, its name and one line in each language, its public origin, the
   binding (Cloudflare) or URL (local) of its read API and of its
   subscriptions, and whether it is live. Only live beats are shown. The
   list is configuration, not a setting in the `settings` table, because the
   landing app has no database; invariant 9 governs the instances.

4. **Live figures, read through the beat's public API, never by the
   browser.** The big card's figures and its top three waves come from
   `GET /api/v1/board` on the beat (`Edition` in `@bd/contracts`), parsed
   with its schema. On Cloudflare the request goes over a service binding to
   `bd-web`; locally to the beat's local address (`http://localhost:8788`
   by default). The answer is cached at the edge for 5 minutes. On a
   timeout (3 seconds), an error status or a body the schema refuses, the
   card shows no figures and no waves, and the rest of the page renders as
   usual. `bd-web` sends no CORS headers and keeps not sending them. Which
   three figures the card shows is the boards'; a figure the API does not
   have (for example a source count) is either added to the read contract
   in its own issue or replaced, the owner's call when the boards land.
   The demo figures on the boards (196, 181, 171, 16, 5) and their headlines
   are never written into a page.

5. **The subscribe form posts to the landing page and is passed on to the
   beat's pipeline.** `bd-web` refuses a form posted from another origin
   (`subscribe.ts`), and that stays. The landing Worker binds the beat's
   `bd-pipeline` `SubscriptionsEntrypoint`, as `bd-web` does (0010), with
   the same bot check (trap field and render time) and the same answers;
   locally it calls the local pipeline. With one live beat the form
   subscribes to it; with two or more it carries a beat choice. The
   confirmation email's links go to the beat (`SITE_ORIGIN`).

6. **Languages.** `/` is English, `/zh/` Chinese, `/ja/` Japanese, each a
   page of its own with `hreflang` alternates and `x-default` on `/`, by the
   rule of `apps/web/src/core/languages.ts` (a prefix for the default
   language redirects to the bare path). The language button lists the
   three. Text lives in the landing app's string tables; a string the site's
   tables (`apps/web/src/core/strings/`) already have is taken from there
   word for word. The Chinese and Japanese drafts in
   `design/landing/landing-strings.json` are not reviewed and are reviewed
   by the owner before the page ships.

7. **Dark mode** uses the dark values of `tokens.json` and behaves as the
   site's: it follows the system, remembers a choice, and does not flash.
   The boards draw light only. The first screen's lighthouse takes the
   theme's colours too, so in dark it is a night scene, not a fixed day
   picture (owner, 2026-12-10, #512).
   Amended on 2026-12-12 (owner): the picture is no longer a framed square
   beside the copy but the first screen's background (section 12), and the
   page's sections are not separated by rules: the sea ends in surf, and
   every other section lies on a strip of `tint` with waves for edges.

8. **Narrow screens.** The four section links (and, since 2026-12-13, the
   link to the docs site after them, owner) fold into one menu button; the
   language and theme buttons stay to the right of the wordmark where they
   fit, and on a phone too narrow for both (390px) go to the line under it,
   at the end, before the menu button (owner, 2026-12-10, #510). The boards
   do not draw this.

9. **The footer matches the site's footer** (`apps/web/src/core/pages/footer.tsx`):
   the subscribe form, the same four links and the same lighthouse art, with
   links written as absolute addresses on the beat (`/about#height`,
   `/about#own`, `/about#open`, the repository), and Privacy and Terms on
   the beat. Where the site's bar has its notes, the landing bar has
   "© {year} Breaker Delta" on the left (the year from the clock at render
   time) and "Breaker Delta is open source." on the right. Where the boards
   and the implementation differ, the implementation wins.

10. **Old paths on the root domain.** The paths `bd-web` routes (its route
    table in `src/core/routes.ts`, the subscription routes of
    `subscribe.ts`, the API, share cards, the desk and its files: for
    example `/topic/…`, `/edition/…`, `/record`, `/about`, `/api/v1/…`,
    `/og/…`, `/unsubscribe`, `/feed.xml`), with or without a language
    prefix, answer 301 to the same path and query on the live beat (one
    beat today); a request other than GET or HEAD answers 308, so a mail
    program's one-click unsubscribe keeps its method (owner, 2026-12-10,
    #507). Any other path that is not the landing page's answers 404
    with a link to `/`. A test keeps this list in step with `bd-web`'s
    routes.

11. **The site learns of its sister beats from a setting.** The beat
    switcher in `bd-web`'s masthead and the "other beats" list in its footer
    (board `design/landing/BeatSite.dc.html`) read a setting, `sisterBeats`
    (a list of names and origins), empty by default, so a self-hosted
    instance shows neither. It is a contract change (`@bd/contracts`) in an
    issue of its own.
    Amended in #491: a second setting, `beatsDirectory` (empty by
    default), is where the "All beats" links go; empty, there is none, so
    a self-hosted instance never links to `breakerdelta.com` (owner,
    2026-12-10). The list may hold the site's own entry: the site marks
    the one whose origin is the request's ("You are here") and leaves it
    out of the footer, so no setting names "this beat" (the agent's
    proposal in the plan the owner approved, 2026-12-10).

12. **Mascots.** At most one mascot per illustration, by
    `design/system/components/Mascot/README.md`: Breaker on the first
    screen's lighthouse and beside the subscribe form, Delta on the big
    card.
    Amended on 2026-12-12 (owner): the first screen is one scene, an open
    sea seen from above with an island, the lighthouse, the newsstand,
    Breaker and Delta, so that one picture holds both mascots. Breaker
    flies across it and back, Delta is the newsstand's cat (it wags its
    tail and answers one click and a double click as on the front page),
    and the beam moves up and down; with motion reduced nothing moves. The
    rule stands for every other illustration.

13. **Local mode.** `bun run landing` starts the landing page on Bun, at
    `BD_LANDING_PORT` (default 8790; 8789 is the bridge), linking to and
    reading the local site (`BD_BEAT_ORIGIN`, default the local site's
    address). No wrangler (0018). `bun run local` does not start it: an
    instance has no landing page (section 1). Amended in #479 from "`bun
    run local` also starts the landing page", which section 1 contradicts.

14. **Nothing moves without the owner.** Deploying `bd-landing`, binding
    `ai-tech.breakerdelta.com` and the root domain, changing `SITE_ORIGIN`
    and retiring whatever serves the root today are the owner's steps, in
    the order of the cutover runbook (`docs/deploy-cloudflare.md`). The
    agent changes no Cloudflare setting, DNS record or binding of a live
    domain.

## Words

"Edition" keeps 0015's meaning: one run's time slot on the newsstand. A
vertical is a beat; code, issues and English UI text say "beat". The boards
in `design/landing/` were drawn calling a beat an "edition" ("Sister
editions", `EditionSite.dc.html`); they are committed with the beat words
(`BeatSite.dc.html`), and the README there notes it. In Japanese a beat is
版 (owner, 2026-12-10), as in the board's 「AI・テック版を開く」; the
Japanese board's エディション is not used.

## Consequences

- `AGENTS.md` no longer says there is no landing page; it says a self-hosted
  instance has none and the official one has `apps/landing` (this PR).
- The privacy page names the beat's host, not `breakerdelta.com` (the line
  "This page covers breakerdelta.com only").
- The production deploy job deploys three Workers, not two.
- Share cards: while two origins serve one beat, each overwrites the
  other's card (0022, "Two origins share one file"). The cutover keeps the
  root domain off `bd-web` once `ai-tech` serves it, and `workers.dev` stays
  behind Cloudflare Access (0019).
