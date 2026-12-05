# Evidence: subscription-prefs

**pass** · 6 of 6 checks pass · head 0f537f9e · plan 429f61c · lock 4d2bcf433075
2026-12-05T05:58:07.007Z · onus 0.10.0 · node v26.7.0 · runtime unknown · model unknown

## No check proves these

- not verified: Where subscribers change how often they hear from us. (Check 2 proves the page offers the three choices and a save button; that saving changes anything needs #81.)
- not covered: needs #81: Reached from the "switch to weekly" and "switch to daily" links in emails and from the button on the confirmation page.
- not verified: A yellow notice at the top says what was just changed and when the next email arrives, with undo. (Check 1 proves the notice's states in the catalog: sun, above the options, the next email's time, an undo control, and in English the change matching the chosen option; that undo works and the notice follows a real change needs #81.)
- not verified: Under it, one of three: every morning, every Monday, none. (Check 2, in the catalog, not on the live page: #81.)
- not verified: Plus email language and a save button. (Check 2, in the catalog; that the language and the choice are saved needs #81.)
- not covered: Live copies, owner only: [canvas](https://claude.ai/artifact/JgaVWBaLnLKMfiibiMgrgB), [design system](https://claude.ai/artifact/JQu8jRY2BDFFYU5F1zLfXf).
- not verified: Take colour, type size and spacing from the design system's tokens; do not hard-code values. (Check 5 proves paper, ink and sun equal the tokens; type size and spacing only by `scripts/check-ui.ts` in `bun run check`.)
- not covered: The boards were never rendered and checked.
- not covered: Where a board and the design system's written description disagree, follow the design system and note it here.
- not covered: Data on the boards is sample data.
- not covered: Read `design/README.md` first.
- not covered: needs #81: A link in an email takes effect on click; the page only shows the result.
- not covered: needs #81: Choosing "none" is the same as unsubscribing and goes to the unsubscribed page.
- not covered: needs #81: The link carries a token; no password is needed.
- not covered: needs #81: The page is not indexed by search engines.
- not verified: The radio options work from the keyboard. (Check 3 drives the states alone in the catalog with real key presses; on the live page, inside the masthead and footer, needs #81.)
- not verified: Matches the boards at desktop and phone widths. (Check 4 proves the parts and their arrangement at 1440 and 390 px; the site's masthead and footer come with the page, #81; how closely the whole matches is judged by a person from the pictures.)
- not verified: Correct in light and dark themes. (Check 5 sees the states alone in the catalog, not on the live page.)
- not verified: No horizontal scrollbar. (Check 6 sees the states alone in the catalog, not on the live page.)
- not covered: UI-42 (#145)
- not covered: UI-45 (#148)
- not covered: #162 for its data: build against the read contracts and fixtures.
- not covered: It does not need the pipeline or the database.
- not covered: Related: #81.
- not covered: Acceptance criteria met
- not covered: `bun run check` passes
- not covered: Rule changes are tested
- not covered: No invariant in `CLAUDE.md` is broken

## Request

> # [UI-46] Subscription preferences page (#149)
> 
> ## Summary
> Where subscribers change how often they hear from us.
> 
> ## What to build
> Reached from the "switch to weekly" and "switch to daily" links in emails and from the button on the confirmation page. A yellow notice at the top says what was just changed and when the next email arrives, with undo. Under it, one of three: every morning, every Monday, none. Plus email language and a save button.
> 
> ## Design
> - Boards: 39, 40. Files in [`design/boards/`](https://github.com/daiyanze/breaker-delta/tree/develop/design/boards): `Prefs2.dc.html`, `Prefs2Mobile.dc.html`. The index is in [`design/README.md`](https://github.com/daiyanze/breaker-delta/tree/develop/design/README.md).
> - Components: `design/system/components/Mascot/`.
> - Live copies, owner only: [canvas](https://claude.ai/artifact/JgaVWBaLnLKMfiibiMgrgB), [design system](https://claude.ai/artifact/JQu8jRY2BDFFYU5F1zLfXf).
> - Take colour, type size and spacing from the design system's tokens; do not hard-code values.
> - The boards were never rendered and checked. Where a board and the design system's written description disagree, follow the design system and note it here. Data on the boards is sample data. Read `design/README.md` first.
> 
> ## Acceptance criteria
> - [ ] A link in an email takes effect on click; the page only shows the result.
> - [ ] Choosing "none" is the same as unsubscribing and goes to the unsubscribed page.
> - [ ] The link carries a token; no password is needed.
> - [ ] The page is not indexed by search engines.
> - [ ] The radio options work from the keyboard.
> - [ ] Matches the boards at desktop and phone widths.
> - [ ] Correct in light and dark themes.
> - [ ] No horizontal scrollbar.
> 
> ## Depends on
> - UI-42 (#145)
> - UI-45 (#148)
> - #162 for its data: build against the read contracts and fixtures. It does not need the pipeline or the database.
> 
> ## Related
> Related: #81.
> 
> ## Definition of done
> - [ ] Acceptance criteria met
> - [ ] `bun run check` passes
> - [ ] Rule changes are tested
> - [ ] No invariant in `CLAUDE.md` is broken
> 
> ---
> _Generated by [Claude Code](https://claude.ai/code)_

## Project tests: pass

`bun run check`

## Passed

### 1-notice-what-changed-undo.mjs: pass

Before, at the lock (1):
```
FAIL: the catalog (396 states) has no subscription preferences state in en, zh, ja: a notice (role="status"), three radio options of one group and a submit button, the notice in that language
```
Now (0):
```
PASS: 7 states in en/zh/ja: a yellow (sun) notice above the options says the next email's time and holds undo; in English SubscriptionPrefs/default says weekly with every Monday chosen and SubscriptionPrefs/daily says daily with every morning chosen
```

### 2-three-choices-language-save.mjs: pass

Before, at the lock (1):
```
FAIL: the catalog (396 states) has no subscription preferences state in en, zh, ja: a notice (role="status"), three radio options of one group and a submit button, the notice in that language
```
Now (0):
```
PASS: 7 states in en/zh/ja: three radio options under a group name, one chosen (every morning, every Monday, not at all in English), an emails' language control with English/中文/日本語, and a save button in their form
```

### 3-radios-keyboard.mjs: pass

Before, at the lock (1):
```
FAIL: the catalog (396 states) has no subscription preferences state in en, zh, ja: a notice (role="status"), three radio options of one group and a submit button, the notice in that language
```
Now (0):
```
PASS: with the keyboard only (SubscriptionPrefs/default, SubscriptionPrefs/zh, SubscriptionPrefs/ja): Tab reaches the chosen option with a focus mark, arrows move and choose, Space keeps, Tab leaves the group and Shift+Tab returns
```

### 4-matches-boards.mjs: pass

Before, at the lock (1):
```
FAIL: the catalog (396 states) has no subscription preferences state in en, zh, ja: a notice (role="status"), three radio options of one group and a submit button, the notice in that language
```
Now (0):
```
PASS: 14 views in en/zh/ja: Breaker standing in a rail beside the notice and options at 1440 px, above them at 390 px; options stacked, language and save under them; chosen option marked; larger title on desktop; 14 pictures saved
```
![subscription-prefs.SubscriptionPrefs_daily-ja.ja.desktop.png](subscription-prefs/4-matches-boards.mjs/subscription-prefs.SubscriptionPrefs_daily-ja.ja.desktop.png)
![subscription-prefs.SubscriptionPrefs_daily-ja.ja.phone.png](subscription-prefs/4-matches-boards.mjs/subscription-prefs.SubscriptionPrefs_daily-ja.ja.phone.png)
![subscription-prefs.SubscriptionPrefs_daily-zh.zh.desktop.png](subscription-prefs/4-matches-boards.mjs/subscription-prefs.SubscriptionPrefs_daily-zh.zh.desktop.png)
![subscription-prefs.SubscriptionPrefs_daily-zh.zh.phone.png](subscription-prefs/4-matches-boards.mjs/subscription-prefs.SubscriptionPrefs_daily-zh.zh.phone.png)
![subscription-prefs.SubscriptionPrefs_daily.en.desktop.png](subscription-prefs/4-matches-boards.mjs/subscription-prefs.SubscriptionPrefs_daily.en.desktop.png)
![subscription-prefs.SubscriptionPrefs_daily.en.phone.png](subscription-prefs/4-matches-boards.mjs/subscription-prefs.SubscriptionPrefs_daily.en.phone.png)
![subscription-prefs.SubscriptionPrefs_default.en.desktop.png](subscription-prefs/4-matches-boards.mjs/subscription-prefs.SubscriptionPrefs_default.en.desktop.png)
![subscription-prefs.SubscriptionPrefs_default.en.phone.png](subscription-prefs/4-matches-boards.mjs/subscription-prefs.SubscriptionPrefs_default.en.phone.png)
![subscription-prefs.SubscriptionPrefs_ja.ja.desktop.png](subscription-prefs/4-matches-boards.mjs/subscription-prefs.SubscriptionPrefs_ja.ja.desktop.png)
![subscription-prefs.SubscriptionPrefs_ja.ja.phone.png](subscription-prefs/4-matches-boards.mjs/subscription-prefs.SubscriptionPrefs_ja.ja.phone.png)
![subscription-prefs.SubscriptionPrefs_long.en.desktop.png](subscription-prefs/4-matches-boards.mjs/subscription-prefs.SubscriptionPrefs_long.en.desktop.png)
![subscription-prefs.SubscriptionPrefs_long.en.phone.png](subscription-prefs/4-matches-boards.mjs/subscription-prefs.SubscriptionPrefs_long.en.phone.png)
![subscription-prefs.SubscriptionPrefs_zh.zh.desktop.png](subscription-prefs/4-matches-boards.mjs/subscription-prefs.SubscriptionPrefs_zh.zh.desktop.png)
![subscription-prefs.SubscriptionPrefs_zh.zh.phone.png](subscription-prefs/4-matches-boards.mjs/subscription-prefs.SubscriptionPrefs_zh.zh.phone.png)

### 5-light-and-dark.mjs: pass

Before, at the lock (1):
```
FAIL: the catalog (396 states) has no subscription preferences state in en, zh, ja: a notice (role="status"), three radio options of one group and a submit button, the notice in that language
```
Now (0):
```
PASS: 28 views (preferences states, en/zh/ja, light and dark, 1440 and 390 px): theme paper, ink headings, sun notice, all text readable, controls stand out, Breaker visible; 28 pictures saved
```
![subscription-prefs.SubscriptionPrefs_daily-ja.ja.dark.desktop.png](subscription-prefs/5-light-and-dark.mjs/subscription-prefs.SubscriptionPrefs_daily-ja.ja.dark.desktop.png)
![subscription-prefs.SubscriptionPrefs_daily-ja.ja.dark.phone.png](subscription-prefs/5-light-and-dark.mjs/subscription-prefs.SubscriptionPrefs_daily-ja.ja.dark.phone.png)
![subscription-prefs.SubscriptionPrefs_daily-ja.ja.light.desktop.png](subscription-prefs/5-light-and-dark.mjs/subscription-prefs.SubscriptionPrefs_daily-ja.ja.light.desktop.png)
![subscription-prefs.SubscriptionPrefs_daily-ja.ja.light.phone.png](subscription-prefs/5-light-and-dark.mjs/subscription-prefs.SubscriptionPrefs_daily-ja.ja.light.phone.png)
![subscription-prefs.SubscriptionPrefs_daily-zh.zh.dark.desktop.png](subscription-prefs/5-light-and-dark.mjs/subscription-prefs.SubscriptionPrefs_daily-zh.zh.dark.desktop.png)
![subscription-prefs.SubscriptionPrefs_daily-zh.zh.dark.phone.png](subscription-prefs/5-light-and-dark.mjs/subscription-prefs.SubscriptionPrefs_daily-zh.zh.dark.phone.png)
![subscription-prefs.SubscriptionPrefs_daily-zh.zh.light.desktop.png](subscription-prefs/5-light-and-dark.mjs/subscription-prefs.SubscriptionPrefs_daily-zh.zh.light.desktop.png)
![subscription-prefs.SubscriptionPrefs_daily-zh.zh.light.phone.png](subscription-prefs/5-light-and-dark.mjs/subscription-prefs.SubscriptionPrefs_daily-zh.zh.light.phone.png)
![subscription-prefs.SubscriptionPrefs_daily.en.dark.desktop.png](subscription-prefs/5-light-and-dark.mjs/subscription-prefs.SubscriptionPrefs_daily.en.dark.desktop.png)
![subscription-prefs.SubscriptionPrefs_daily.en.dark.phone.png](subscription-prefs/5-light-and-dark.mjs/subscription-prefs.SubscriptionPrefs_daily.en.dark.phone.png)
![subscription-prefs.SubscriptionPrefs_daily.en.light.desktop.png](subscription-prefs/5-light-and-dark.mjs/subscription-prefs.SubscriptionPrefs_daily.en.light.desktop.png)
![subscription-prefs.SubscriptionPrefs_daily.en.light.phone.png](subscription-prefs/5-light-and-dark.mjs/subscription-prefs.SubscriptionPrefs_daily.en.light.phone.png)
![subscription-prefs.SubscriptionPrefs_default.en.dark.desktop.png](subscription-prefs/5-light-and-dark.mjs/subscription-prefs.SubscriptionPrefs_default.en.dark.desktop.png)
![subscription-prefs.SubscriptionPrefs_default.en.dark.phone.png](subscription-prefs/5-light-and-dark.mjs/subscription-prefs.SubscriptionPrefs_default.en.dark.phone.png)
![subscription-prefs.SubscriptionPrefs_default.en.light.desktop.png](subscription-prefs/5-light-and-dark.mjs/subscription-prefs.SubscriptionPrefs_default.en.light.desktop.png)
![subscription-prefs.SubscriptionPrefs_default.en.light.phone.png](subscription-prefs/5-light-and-dark.mjs/subscription-prefs.SubscriptionPrefs_default.en.light.phone.png)
![subscription-prefs.SubscriptionPrefs_ja.ja.dark.desktop.png](subscription-prefs/5-light-and-dark.mjs/subscription-prefs.SubscriptionPrefs_ja.ja.dark.desktop.png)
![subscription-prefs.SubscriptionPrefs_ja.ja.dark.phone.png](subscription-prefs/5-light-and-dark.mjs/subscription-prefs.SubscriptionPrefs_ja.ja.dark.phone.png)
![subscription-prefs.SubscriptionPrefs_ja.ja.light.desktop.png](subscription-prefs/5-light-and-dark.mjs/subscription-prefs.SubscriptionPrefs_ja.ja.light.desktop.png)
![subscription-prefs.SubscriptionPrefs_ja.ja.light.phone.png](subscription-prefs/5-light-and-dark.mjs/subscription-prefs.SubscriptionPrefs_ja.ja.light.phone.png)
![subscription-prefs.SubscriptionPrefs_long.en.dark.desktop.png](subscription-prefs/5-light-and-dark.mjs/subscription-prefs.SubscriptionPrefs_long.en.dark.desktop.png)
![subscription-prefs.SubscriptionPrefs_long.en.dark.phone.png](subscription-prefs/5-light-and-dark.mjs/subscription-prefs.SubscriptionPrefs_long.en.dark.phone.png)
![subscription-prefs.SubscriptionPrefs_long.en.light.desktop.png](subscription-prefs/5-light-and-dark.mjs/subscription-prefs.SubscriptionPrefs_long.en.light.desktop.png)
![subscription-prefs.SubscriptionPrefs_long.en.light.phone.png](subscription-prefs/5-light-and-dark.mjs/subscription-prefs.SubscriptionPrefs_long.en.light.phone.png)
![subscription-prefs.SubscriptionPrefs_zh.zh.dark.desktop.png](subscription-prefs/5-light-and-dark.mjs/subscription-prefs.SubscriptionPrefs_zh.zh.dark.desktop.png)
![subscription-prefs.SubscriptionPrefs_zh.zh.dark.phone.png](subscription-prefs/5-light-and-dark.mjs/subscription-prefs.SubscriptionPrefs_zh.zh.dark.phone.png)
![subscription-prefs.SubscriptionPrefs_zh.zh.light.desktop.png](subscription-prefs/5-light-and-dark.mjs/subscription-prefs.SubscriptionPrefs_zh.zh.light.desktop.png)
![subscription-prefs.SubscriptionPrefs_zh.zh.light.phone.png](subscription-prefs/5-light-and-dark.mjs/subscription-prefs.SubscriptionPrefs_zh.zh.light.phone.png)

### 6-no-horizontal-scrollbar.mjs: pass

Before, at the lock (1):
```
FAIL: the catalog (396 states) has no subscription preferences state in en, zh, ja: a notice (role="status"), three radio options of one group and a submit button, the notice in that language
```
Now (0):
```
PASS: 84 views (7 states of SubscriptionPrefs x light/dark x 320/360/390/768/1024/1440 px) have no horizontal scrollbar
```
