# Evidence: subscription-emails

**fail** · 9 of 9 checks pass · head 830e53c9 · plan d2eaad3 · lock 1975c48c6b4b
2026-12-05T04:26:53.569Z · onus 0.10.0 · node v26.7.0 · runtime unknown · model unknown

## No check proves these

- not covered: The three emails subscribers receive. (the summary; checks 1 to 5, 7 to 9 render all three, but nothing proves they are the only ones)
- not covered: Three templates. (the checks call the pipeline's three functions; nothing proves each is its own `@bd/mail` template)
- not covered: Confirm subscription: one sentence and one button.
- not covered: Weekly edition (Mondays): a bar chart of waves formed each day of the week, the seven highest waves, verdicts due this week. (check 3 only needs the chart's seven day names as text with images off; the Monday schedule, the counts, the seven waves and the verdicts are not checked)
- not covered: Morning edition: wave-count tag, the highest wave, four "Also up" items, verdicts due today, one line on the ebb, and links to unsubscribe and to switch to weekly. (check 3 proves the tallest wave is named, check 5 the unsubscribe link; the tag, the four items, the verdicts, the ebb line and the switch-to-weekly link are not checked)
- not covered: Built with React Email.
- not covered: Boards: 29. Files in [`design/boards/`](https://github.com/daiyanze/breaker-delta/tree/develop/design/boards): `Email2.dc.html`. The index is in [`design/README.md`](https://github.com/daiyanze/breaker-delta/tree/develop/design/README.md).
- not covered: Components: `design/system/components/EmailTemplate/`.
- not covered: Live copies, owner only: [canvas](https://claude.ai/artifact/JgaVWBaLnLKMfiibiMgrgB), [design system](https://claude.ai/artifact/JQu8jRY2BDFFYU5F1zLfXf).
- not covered: Take colour, type size and spacing from the design system's tokens; do not hard-code values.
- not covered: The boards were never rendered and checked. Where a board and the design system's written description disagree, follow the design system and note it here. Data on the boards is sample data. Read `design/README.md` first. (notes for the issue, not behaviour)
- not verified: 600px, single column, light only. (check 1 measures in headless Chromium, not in mail apps; "single column" is read as no two blocks of 40+ characters of running text side by side)
- not verified: When fonts cannot load, Georgia and system fonts keep it readable. (check 2 reads Chromium's computed font stacks with every request refused; it does not open the email in a mail app that strips fonts, and "readable" is read as every stack naming Georgia or a listed system font and ending in a generic family)
- not verified: With images off the content is complete. (check 3 removes images and inline SVG from the HTML and looks for alt text, the tallest wave and the seven day names; it cannot know every piece of content the writer put in an image)
- not verified: The confirmation link is valid for 48 hours. (no subscribe endpoint exists to call; check 6 runs the writer's own tests named for 48 hours and cannot see that they test the link's real life)
- not verified: Each subscriber gets the email in their language. (check 8 passes the language to the pipeline's functions; that the sender reads it from the subscriber's row is not checked, since no send path exists)
- not covered: Emails are rendered and sent by `apps/pipeline`; (check 9 proves the pipeline renders all three and its MailEntrypoint offers each; no code sends an edition yet, so "sent" is not checked)
- not verified: `apps/web` never sends mail. (check 9 scans apps/web's files for mail bindings, libraries, SMTP and send calls; a sender built at run time would pass)
- not covered: UI-05 (#108)
- not covered: #273 (`@bd/mail`, ADR 0020)
- not covered: #162 for its data: build against the read contracts and fixtures. It does not need the pipeline or the database. (the checks pass a fixture ReadQueries; nothing proves the code uses no database)
- not covered: Related: #83, #81. #83 has been updated to cover the weekly edition.
- not covered: Acceptance criteria met (the checks above)
- not covered: `bun run check` passes
- not covered: Rule changes are tested
- not covered: No invariant in `CLAUDE.md` is broken

## Request

> # [UI-40] Subscription emails
> 
> ## Summary
> The three emails subscribers receive.
> 
> ## What to build
> Three templates. Confirm subscription: one sentence and one button. Weekly edition (Mondays): a bar chart of waves formed each day of the week, the seven highest waves, verdicts due this week. Morning edition: wave-count tag, the highest wave, four "Also up" items, verdicts due today, one line on the ebb, and links to unsubscribe and to switch to weekly. Built with React Email.
> 
> ## Design
> - Boards: 29. Files in [`design/boards/`](https://github.com/daiyanze/breaker-delta/tree/develop/design/boards): `Email2.dc.html`. The index is in [`design/README.md`](https://github.com/daiyanze/breaker-delta/tree/develop/design/README.md).
> - Components: `design/system/components/EmailTemplate/`.
> - Live copies, owner only: [canvas](https://claude.ai/artifact/JgaVWBaLnLKMfiibiMgrgB), [design system](https://claude.ai/artifact/JQu8jRY2BDFFYU5F1zLfXf).
> - Take colour, type size and spacing from the design system's tokens; do not hard-code values.
> - The boards were never rendered and checked. Where a board and the design system's written description disagree, follow the design system and note it here. Data on the boards is sample data. Read `design/README.md` first.
> 
> ## Acceptance criteria
> - [ ] 600px, single column, light only.
> - [ ] When fonts cannot load, Georgia and system fonts keep it readable.
> - [ ] With images off the content is complete.
> - [ ] No motion.
> - [ ] Every email has an unsubscribe link.
> - [ ] The confirmation link is valid for 48 hours.
> - [ ] Summaries published as unverified are left out (fact gate, #83).
> - [ ] Each subscriber gets the email in their language.
> - [ ] Emails are rendered and sent by `apps/pipeline`; `apps/web` never sends mail.
> 
> ## Depends on
> - UI-05 (#108)
> - #273 (`@bd/mail`, ADR 0020)
> - #162 for its data: build against the read contracts and fixtures. It does not need the pipeline or the database.
> 
> ## Related
> Related: #83, #81. #83 has been updated to cover the weekly edition.
> 
> ## Definition of done
> - [ ] Acceptance criteria met
> - [ ] `bun run check` passes
> - [ ] Rule changes are tested
> - [ ] No invariant in `CLAUDE.md` is broken
> 
> ---
> _Generated by [Claude Code](https://claude.ai/code)_

## Project tests: FAIL

`bun run check` (1)
```
389 │ + ········[a,·b,·c].map(async·(r)·=>·Bun.hash(await·r?.arrayBuffer())),
    390 390 │         );
    391 391 │         const here = await handle(
  

Checked 706 files in 841ms. No fixes applied.
Found 6 warnings.
Found 2 infos.
$ bun test

apps/web/src/core/pages/life.test.ts:
(fail) the ticks > no label leaves the screen or meets another, from 280 and on a desk, in any language [13201.24ms]
  ^ this test timed out after 5000ms.

 2754 pass
 1 fail
 49 snapshots, 394258 expect() calls
Ran 2755 tests across 184 files. [268.35s]
error: script "test" exited with code 1
error: script "check" exited with code 1
```

## Passed

### 1-600px-one-column-light.mjs: pass

Before, at the lock (1):
```
FAIL: apps/pipeline/src/core/mail.ts has no morning or weekly email function (exports: confirmEmail)
```
Now (0):
```
PASS: 9 renders (confirm, morning, weekly x en, zh, ja) are 600px wide, one column of text, and identical in dark mode
```
![email-confirm-en.png](subscription-emails/1-600px-one-column-light.mjs/email-confirm-en.png)
![email-morning-en.png](subscription-emails/1-600px-one-column-light.mjs/email-morning-en.png)
![email-weekly-en.png](subscription-emails/1-600px-one-column-light.mjs/email-weekly-en.png)

### 2-font-fallback.mjs: pass

Before, at the lock (1):
```
FAIL: apps/pipeline/src/core/mail.ts has no morning or weekly email function (exports: confirmEmail)
```
Now (0):
```
PASS: with no font able to load, every text in 9 renders (3 emails x 3 languages) falls back to Georgia or system fonts (18 stacks checked)
```

### 3-images-off.mjs: pass

Before, at the lock (1):
```
FAIL: apps/pipeline/src/core/mail.ts has no morning or weekly email function (exports: confirmEmail)
```
Now (0):
```
PASS: images off, all 9 renders keep their text: every image has alt text, the morning email names its tallest wave and the weekly chart names all seven days
```

### 4-no-motion.mjs: pass

Before, at the lock (1):
```
FAIL: apps/pipeline/src/core/mail.ts has no morning or weekly email function (exports: confirmEmail)
```
Now (0):
```
PASS: 9 renders (3 emails x 3 languages) run no animation, change nothing over 1.5 seconds and hold no animated markup
```

### 5-unsubscribe-link.mjs: pass

Before, at the lock (1):
```
FAIL: apps/pipeline/src/core/mail.ts has no morning or weekly email function (exports: confirmEmail)
```
Now (0):
```
PASS: confirm, morning and weekly each have an unsubscribe link in en, zh and ja (confirm -> https://breakerdelta.test/k/unsubscribeHref; morning -> https://breakerdelta.test/k/unsubscribeHref; weekly -> https://breakerdelta.test/k/unsubscribeHref)
```

### 6-confirm-link-48-hours.mjs: pass

Before, at the lock (1):
```
FAIL: no test file mentions a confirmation and 48 hours
```
Now (0):
```
PASS: 2 tests named for the 48-hour confirmation link pass (apps/pipeline/src/core/confirm-link.test.ts)
```

### 7-unverified-left-out.mjs: pass

Before, at the lock (1):
```
FAIL: apps/pipeline/src/core/mail.ts has no morning or weekly email function (exports: confirmEmail)
```
Now (0):
```
PASS: verified summaries show in the morning email (en, zh, ja); with every summary labelled unverified, none reaches the confirm, morning or weekly email in any language
```

### 8-subscriber-language.mjs: pass

Before, at the lock (1):
```
FAIL: apps/pipeline/src/core/mail.ts has no morning or weekly email function (exports: confirmEmail)
```
Now (0):
```
PASS: each of the 3 emails comes in the subscriber's language, from that language's mail-strings entry (confirm/en 8, confirm/zh 7, confirm/ja 7, morning/en 16, morning/zh 17, morning/ja 17, weekly/en 15, weekly/zh 15, weekly/ja 15)
```

### 9-pipeline-renders-web-never-sends.mjs: pass

Before, at the lock (1):
```
FAIL: apps/pipeline/src/core/mail.ts has no morning or weekly email function (exports: confirmEmail)
```
Now (0):
```
PASS: apps/pipeline renders confirm, morning and weekly and its MailEntrypoint serves each; nothing in apps/web (101 files) can send mail
```
