# Coverage: landing-page (#493)

Every check starts the real local landing server (`startLanding`, the adapter of `bun run landing`) and reads it in headless Chromium (`harness.ts`). Checks 1 and 3 point the first live beat at the real local beat site (`startSite`, the adapter of `bun run local`) with `READ_SOURCE=fixtures` and the `busy` set, so the beat card's figures come over HTTP from the site's `GET /api/v1/board`. Check 2 points it at a port nothing listens on. The subscribe form's posts are not driven here; `apps/landing/src/core/footer.test.ts` and the browser run in #532 cover them.

- verified: 3 languages × 2 themes, wide (1440) and narrow (390): status, language, the theme's `paper` ground and `ink` title from `design/system/tokens.json`, no sideways scroll, no console error, three live figures (check 1, 12 pictures).
- verified: the page still works when bd-web is unavailable: 200 within the board reader's timeout, the beat card without figures or waves, every section and the footer (check 2, 3 pictures).
- verified: the parts in the boards' order and arrangement: masthead header before `<main>` with the tools, the five sections and the footer in order, the four section links, side by side at 1440 and stacked at 390 for the first screen and the beat card (check 3).
- not verified by a check: likeness to the boards beyond order and arrangement (type, spacing, drawings) is for a person, from the pictures; the differences are listed in `evidence/landing-page.md`.
- not verified by a check: that ADR 0026, `design/landing/` and the issues agree; reviewed by hand in `evidence/landing-page.md`.
