# Feature map

One file per thing a user can do with local mode, written from the user's
side: what it is, how to reach it, what correct looks like, and the commands
that check it. Keep each file true to the app; see "When the map is wrong"
in `../README.md`.

| Feature | File | Checked in CI by |
| --- | --- | --- |
| Start local mode and get a first run | `first-run.md` | `verify-local-selftest.sh` (up, doctor, sql); the full run's tables: `scripts/local-full-run.test.ts` (`bun run check`) and `spike-local.ts` (executable) |
| Run the current slot again | `tick.md` | `verify-local-selftest.sh` (tick) |
| Read the run report | `report.md` | not driven in CI; the route: `apps/pipeline/test/report.test.ts` (`bun run check`) |
| Read the front page | `front-page.md` | `verify-local-selftest.sh` (get /) |
| See the front page with nothing, or little, to show | `empty-states.md` | not driven in CI; the pages: `apps/web/src/local/empty.test.ts` (`bun run check`) |
| Read a topic's page | `topic-page.md` | not driven in CI; the route: `apps/web/src/local/topic.test.ts` (`bun run check`) |
| Get a topic's share card | `share-cards.md` | not driven in CI; the drawing and the routes: `apps/pipeline/test/cards.test.ts`, `apps/web/src/local/cards.test.ts` (`bun run check`); both Workers: the `cloudflare` job in `ci.yml` |
| Get the site's own share cards | `site-cards.md` | not driven in CI; the drawing and the routes: `apps/pipeline/test/site-cards.test.ts`, `apps/web/src/local/cards.test.ts` (`bun run check`) |
| Follow the site from a feed reader, a crawler or a model | `feeds.md` | not driven in CI; the routes: `apps/web/src/local/files.test.ts` (`bun run check`) |
| Read what changed | `changes.md` | not driven in CI; the route: `apps/web/src/local/changes.test.ts` (`bun run check`) |
| Read the board, changes, a topic and the track record as JSON (`/api/v1`) | `api.md` | not driven in CI; the routes, the contract checks and the rate limit: `apps/web/test/api.test.ts` (`bun run check`) |
| Read the track record | `record.md` | not driven in CI; the route: `apps/web/src/local/record.test.ts` (`bun run check`) |
| Search the waves, echoes and sources | `search.md` | not driven in CI; the route: `apps/web/src/local/search.test.ts` (`bun run check`) |
| Read the sources page and a source group's page | `sources.md` | not driven in CI; the routes: `apps/web/src/local/sources.test.ts` (`bun run check`) |
| Read every echo of the day | `echoes.md` | not driven in CI; the route: `apps/web/src/local/echoes.test.ts` (`bun run check`) |
| Use the subscribe form; the unsubscribed page's states | `subscribe-form.md` | not driven in CI; the markup and the address rule: `packages/ui/src/patterns/SubscribeForm/SubscribeForm.test.tsx`, `MailAnswer/MailAnswer.test.tsx` (`bun run check`) |
| Read the site in another language | `languages.md` | not driven in CI; the routes: `apps/web/src/local/languages.test.ts` (`bun run check`) |
| Read a Chinese or Japanese page (its type and fonts) | `cjk-type.md` | not driven in CI; the markup and the rules: `packages/ui/src/runtime/Document.test.tsx`, `packages/ui/src/styles/styles.test.ts`, `packages/ui/src/build/build.test.ts` (`bun run check`); the pictures: the `screenshots` job in `screens.yml` |
| See every component in every state (`/_catalog`) | `catalog.md` | the route: `apps/web/src/local/catalog.test.ts` (`bun run check`); the screenshots: the `screenshots` job in `screens.yml` |
| Set up a new install from the desk (first-run setup) | `desk-setup.md` | not driven in CI; the pipeline side: `apps/pipeline/test/setup.test.ts`, the routes: `apps/web/test/desk-setup.test.ts` (`bun run check`) |
| Open the desk (`/admin`) and sign in | `desk.md` | not driven in CI; the gate and the routes: `apps/web/test/desk.test.ts`, the audit log: `apps/pipeline/test/desk.test.ts` (`bun run check`) |
| Delete topics never summarized from the desk (#460) | `desk-delete.md` | not driven in CI; the pipeline side: `apps/pipeline/test/desk-delete.test.ts`, the routes: `apps/web/test/desk-tabs.test.ts` (`bun run check`) |
| Retry the latest slot from the desk (#453) | `desk-retry.md` | not driven in CI; the pipeline side: `apps/pipeline/test/retry.test.ts`, the routes: `apps/web/test/desk-tabs.test.ts`, local mode: `apps/pipeline/test/local-server.test.ts` (`bun run check`) |
| Change the settings in the desk (`/admin/settings`) | `settings.md` | not driven in CI; the routes: `apps/web/test/desk-settings.test.ts`, the pipeline side: `apps/pipeline/test/desk-settings.test.ts` (`bun run check`) |
| Confirm, overrule or revise a verdict in the desk (`/admin/verdicts`) | `verdicts.md` | not driven in CI; the routes: `apps/web/test/desk-verdicts.test.ts`, the pipeline side: `apps/pipeline/test/desk-verdicts.test.ts` (`bun run check`) |
| Answer model calls through the local bridge | `model-bridge.md` | not driven in CI; the bridge's behaviour: `apps/local/test/bridge.test.ts`, a run through it: `scripts/local-bridge.test.ts` (`bun run check`) |
| Visit counters and the cookie choice | `analytics.md` | not driven in CI; `apps/web/test/analytics.test.tsx` and `packages/ui/src/patterns/ConsentBar/consent.test.ts` (`bun run check`) |
| See the landing page (`bun run landing`) in three languages and both themes, and with the beat site down | `landing.md` | not driven in CI; `acceptance/landing-page/` by hand (evidence: `evidence/landing-page.md`); the routes: `apps/landing/src/core/*.test.ts` (`bun run check`) |

Not driven by this procedure, and where each is checked instead:

- The single-file executable a user downloads: `spike-local.yml`, jobs
  `local` and `downloaded`; published per OS for each `v*` tag by
  `release.yml`. Where it keeps its data (the user's data folder unless
  `BD_DATA_DIR` is set, `apps/local/data-dir.ts`): `apps/local/test/data-dir.test.ts`
  (`bun run check`). By hand: `bun run build:local`, then run
  `dist/breaker-delta` from any folder with a throwaway `HOME`, stop it,
  start it again from another folder; its start line names the same data
  folder and `/health` on the pipeline shows the earlier run.
- Source reachability (`bun run probe`): needs the network, so it is run by
  hand (`docs/spikes/m0.md`).
- The Cloudflare adapter: the `cloudflare` job in `ci.yml` (miniflare).
