# See the landing page (`bun run landing`)

**What it is.** The official root domain's landing page (ADR 0026), its own
app, `apps/landing`, not part of an instance: no database. It lists the
beats and reads the first live beat's live figures from that beat site's
public read API (`GET /api/v1/board`), server side; when the beat site does
not answer, the figures and waves are left out and the rest renders.

**How to reach it.** `bun run local` for the beat site (port 8788), then in
another terminal `bun run landing` (port 8790; `BD_BEAT_ORIGIN` points the
first live beat elsewhere). Open `http://localhost:8790/`, `/zh/`, `/ja/`.
The footer's form passes a post to the local beat site's `/subscribe` (only a
beat on this machine is ever asked).

**Correct looks like:**

- `/`, `/zh/` and `/ja/` answer 200 in their language, in light and dark
  (following the system until the theme switch is pressed; no flash of the
  other theme), at 1440 and 390 px, with no sideways scroll.
- The masthead is a header before `<main>`; then the first screen, Beats
  (the beat card with three live figures and the top three waves), How a
  wave forms, Were we right?, Run your own, and the footer.
- With the beat site stopped, or `BD_BEAT_ORIGIN=http://127.0.0.1:9`, the
  pages still answer 200 at once and the beat card has no figures or waves.
- An unknown path answers 404 with the masthead.

**Commands that check it.** The acceptance checks in
`acceptance/landing-page/` start both servers themselves:

```sh
CHROME_PATH=/usr/bin/google-chrome node acceptance/landing-page/1-three-languages-two-themes.mjs
CHROME_PATH=/usr/bin/google-chrome node acceptance/landing-page/2-beat-site-down.mjs
CHROME_PATH=/usr/bin/google-chrome node acceptance/landing-page/3-matches-boards.mjs
```

`CHROME_PATH` names a browser when playwright's own is not installed. Set `ONUS_PICTURES` to a folder to keep their pictures. The evidence of the
last run is `evidence/landing-page.md`.
