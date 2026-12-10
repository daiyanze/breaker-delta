# Evidence: landing-page

**pass** · 3 of 3 checks pass · head c6c0854 (develop with #522, #528, #530, #531, #532, #533) · 2026-12-10T09:42:57Z · bun 1.4.4 · Chrome (CHROME_PATH=/usr/bin/google-chrome)

Run by hand, not by the onus tool: each check was run with `ONUS_PICTURES=evidence/landing-page/<check>/ node acceptance/landing-page/<check>`. There is no `LOCK.json` and no "before" run, because the checks were written after the page was built. What the checks do not prove is in `acceptance/landing-page/COVERAGE.md`.

## Request

#493: verify the landing page on local mode in three languages and both themes, against the boards; the bd-web-down case; ADR, boards and issues agree.

## Project tests: pass

`bun run check`

## Passed

### 1-three-languages-two-themes.mjs: pass

```
PASS: 3 languages × 2 themes × 2 widths: 200 in each language, paper ground and ink title of each theme, no sideways scroll, no console error, 3 live figures from the local beat site's board; 12 pictures saved
```
![landing.en.light.desktop.png](landing-page/1-three-languages-two-themes.mjs/landing.en.light.desktop.png)
![landing.en.light.phone.png](landing-page/1-three-languages-two-themes.mjs/landing.en.light.phone.png)
![landing.en.dark.desktop.png](landing-page/1-three-languages-two-themes.mjs/landing.en.dark.desktop.png)
![landing.en.dark.phone.png](landing-page/1-three-languages-two-themes.mjs/landing.en.dark.phone.png)
![landing.zh.light.desktop.png](landing-page/1-three-languages-two-themes.mjs/landing.zh.light.desktop.png)
![landing.zh.light.phone.png](landing-page/1-three-languages-two-themes.mjs/landing.zh.light.phone.png)
![landing.zh.dark.desktop.png](landing-page/1-three-languages-two-themes.mjs/landing.zh.dark.desktop.png)
![landing.zh.dark.phone.png](landing-page/1-three-languages-two-themes.mjs/landing.zh.dark.phone.png)
![landing.ja.light.desktop.png](landing-page/1-three-languages-two-themes.mjs/landing.ja.light.desktop.png)
![landing.ja.light.phone.png](landing-page/1-three-languages-two-themes.mjs/landing.ja.light.phone.png)
![landing.ja.dark.desktop.png](landing-page/1-three-languages-two-themes.mjs/landing.ja.dark.desktop.png)
![landing.ja.dark.phone.png](landing-page/1-three-languages-two-themes.mjs/landing.ja.dark.phone.png)

The figures and headlines in these pictures are the `busy` fixture set's, served by the local beat site's API; some of its numbers and headlines are the boards' samples. None is in the landing page's code (`apps/landing/src/core/home.test.ts`, `directory.test.ts`).

### 2-beat-site-down.mjs: pass

```
[landing] ai-tech board: error TypeError
PASS: beat site down: /, /zh/, /ja/ answer 200, the beat card without figures or waves, the four sections and the footer there; 3 pictures saved
```
The first line is the landing server's own log of the failed board read: the kind of error, no body.

![down.en.png](landing-page/2-beat-site-down.mjs/down.en.png)
![down.zh.png](landing-page/2-beat-site-down.mjs/down.zh.png)
![down.ja.png](landing-page/2-beat-site-down.mjs/down.ja.png)

### 3-matches-boards.mjs: pass

```
PASS: masthead header before <main> with the tools; first screen, Beats, How, Record, Run, footer in the boards' order; four section links; side by side at 1440 px, stacked at 390 px, in 3 languages; 2 pictures saved
```
![layout.en.desktop.png](landing-page/3-matches-boards.mjs/layout.en.desktop.png)
![layout.en.phone.png](landing-page/3-matches-boards.mjs/layout.en.phone.png)

## Against the boards

Compared by eye with `design/landing/Landing{En,Zh,Ja}.dc.html`. Each difference below is either the owner's decision, the design system's (L33), or the implementation's by ADR 0026 section 9 ("where the boards and the implementation differ, the implementation wins"), and each is recorded where it was decided.

| Where | The boards | The page | Why, and where it is recorded |
| --- | --- | --- | --- |
| Masthead, Japanese | エディション | 版 | The owner, 2026-12-10 (#509); ADR 0026 table |
| Masthead, last link, Chinese | 自己运行 | 自己运行 | Matches (owner, #531) |
| Hero picture in dark | light only | a night scene | The owner, 2026-12-10 (#512); ADR 0026 §7 via #511 |
| Hero picture label | the footer's, with a sailboat | its own, no sailboat | The owner, 2026-12-10 (#522) |
| Beat card: "Sample data" mark | drawn | not drawn | Real data or nothing (ADR 0026 §4); #528 |
| "In preparation" cards | drawn | none | No placeholders (owner, 2026-12-09; ADR 0026 table) |
| Beat card: frame | 40px down, the cat reaching into the padding | 62px down, the cat inside the component | Review of #528 |
| Beat card: kicker | 18px | 18px | Matches (owner, #528) |
| Rows of small cards and steps | 3 across, one column under 760px | 3 across where they fit, down to one (220px) | 760px is not one of the design system's breakpoints; #528, #530 |
| Verdict step's stamps | hand-drawn red and grey | the site's `Stamp` (hit, miss) | The design system over the board (L33); #530 |
| Record button, Run heading, Chinese and Japanese | 打开战绩页, 自己跑一个, 的中記録を開く, 自分で動かす | the same | Matches (owner, #530) |
| Footer link texts | the board's | the site's (`footer.*`) | ADR 0026 §9: the footer is the site's |
| Footer: Breaker with a letter | beside the label | at the end of the label's line | ADR 0026 §12; #532 |
| Beat choice in the form | not drawn | a select, only with two or more live beats with mail on | The owner, 2026-12-10 (#487) |

## ADR, boards and issues

Read together on this head: ADR 0026 (with the amendment in #511, not merged yet), `design/landing/README.md` and issues #477 to #494 and #534. They agree, with these points still open:

- **ADR 0026 §5 does not say how the landing page learns that a beat's mail is on.** The owner chose a field in the beat list (`mail`, #487, recorded on the issue). Proposal: one line in §5 in a later amendment; `docs/adr` is protected, so the owner decides.
- **ADR 0026 §5 says the form "posts to the landing page"; the path is `/signup`** (`/zh/signup`, `/ja/signup`), because `/subscribe` is one of the site's old paths that §10 redirects. Recorded in #532; the same amendment could name it.
- **`design/landing/README.md` called the Chinese and Japanese texts unreviewed drafts**; the owner approved them in #509. Fixed in this PR.
- **#482, #483 and #484 are still open** although their work is merged (#509; #510 and #522; #512, #522 and #531), and I find nothing in their criteria left to do. For the owner to close.
- **#511 is open.** Until it is merged, the ADR on `develop` lacks the 2026-12-10 decisions (版, the phone masthead, 308, the night picture).
- **Still to do:** #491 (the beat site's `sisterBeats` setting; protected `packages/contracts`), #492 (CI, previews and deploy for `bd-landing`; protected `.github`), #494 (the cutover runbook). #534 (the 404 page) is in review as #535.
