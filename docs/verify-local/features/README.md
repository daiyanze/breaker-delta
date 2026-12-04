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
| Read a topic's page | `topic-page.md` | not driven in CI; the route: `apps/web/src/local/topic.test.ts` (`bun run check`) |
| Get a topic's share card | `share-cards.md` | not driven in CI; the drawing and the routes: `apps/pipeline/test/cards.test.ts`, `apps/web/src/local/cards.test.ts` (`bun run check`); both Workers: the `cloudflare` job in `ci.yml` |
| Read the track record | `record.md` | not driven in CI; the route: `apps/web/src/local/record.test.ts` (`bun run check`) |
| Read the site in another language | `languages.md` | not driven in CI; the routes: `apps/web/src/local/languages.test.ts` (`bun run check`) |
| Read a Chinese or Japanese page (its type and fonts) | `cjk-type.md` | not driven in CI; the markup and the rules: `packages/ui/src/runtime/Document.test.tsx`, `packages/ui/src/styles/styles.test.ts`, `packages/ui/src/build/build.test.ts` (`bun run check`); the pictures: the `screenshots` job in `screens.yml` |
| See every component in every state (`/_catalog`) | `catalog.md` | the route: `apps/web/src/local/catalog.test.ts` (`bun run check`); the screenshots: the `screenshots` job in `screens.yml` |
| Answer model calls through the local bridge | `model-bridge.md` | not driven in CI; the bridge's behaviour: `apps/local/test/bridge.test.ts`, a run through it: `scripts/local-bridge.test.ts` (`bun run check`) |

Not driven by this procedure, and where each is checked instead:

- The single-file executable a user downloads: `spike-local.yml`, jobs
  `local` and `downloaded`.
- Source reachability (`bun run probe`): needs the network, so it is run by
  hand (`docs/spikes/m0.md`).
- The Cloudflare adapter: the `cloudflare` job in `ci.yml` (miniflare).
