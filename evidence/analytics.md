# Evidence: analytics

**pass** · 12 of 12 checks pass · head 9b89a29d · plan 1182fad · lock 52bb6905965b
2026-12-06T02:22:36.512Z · onus 0.10.0 · node v26.7.0 · runtime unknown · model unknown

## No check proves these

- not verified: Only Google Analytics sets cookies. Checks 1 and 5 find no cookie in the browser with Umami and Plausible on, but their real scripts are never fetched (no network), so cookies those scripts might set are not seen.
- not verified: When the browser sends Do Not Track or GPC, Google Analytics is not loaded and the bar is not shown; Umami and Plausible still count. Check 4 sees the browser asked to load Umami and Plausible (a script element or request naming their ID); with no network, whether a visit is counted is not seen. The signals are sent as headers and set on `navigator` by a script, not by a browser setting.
- not verified: The built-in Do Not Track options of Umami and Plausible stay off. Check 7 reads the tools' script elements for a Do Not Track option; the tools' own scripts are not run, so an option passed another way (for example through a self-hosted script's own setup) is not seen.
- not verified: The answer is remembered in the browser for 6 months, then asked again. Check 3 moves the page's clock with Playwright and drops cookies that would have expired; the server's clock is not moved, and 6 months is taken as anything from 171 to 189 days.
- not verified: Matches the boards at desktop and phone widths. Check 10 measures what can be measured (a full-width "Cookie choice" region at the window's bottom with a top rule, two equal buttons of one style, a privacy link, the place after the skip link, a footer link naming the answer, the Settings fields and switches inside the window); the rest of the likeness is for a person, from its pictures.
- not verified: Correct in light and dark themes. Check 11 measures the theme, text contrast and control contrast of the bar, the footer link and the three Settings rows; the rest is for a person, from its pictures.
- not covered: Take colour, type size and spacing from the design system's tokens; do not hard-code values.
- not covered: The boards were never rendered and checked.
- not covered: Where a board and the design system's written description disagree, follow the design system and note it here.
- not covered: Data on the boards is sample data.
- not covered: Read `design/README.md` first.
- not covered: Live copies, owner only: canvas, design system.
- not covered: #162 for its data: build against the read contracts and fixtures.
- not covered: It does not need the pipeline or the database.
- not covered: No existing issue covers analytics.
- not covered: The repository's PRIVACY.md will need to match.
- not covered: `bun run check` passes.
- not covered: Rule changes are tested.
- not covered: No invariant in `CLAUDE.md` is broken.

## Request

> # [UI-52] Analytics and the cookie choice bar (#155)
> 
> ## Summary
> Visitor statistics with three optional tools, and a choice bar only when one of them sets cookies.
> 
> ## What to build
> Support Umami, Plausible and Google Analytics; each gets an ID and a switch in the desk's Settings. Only Google Analytics sets cookies: when it is on, a choice bar appears at the bottom of the public site with two buttons of equal size, Allow and No thanks. Add a "Cookie choice" link to the footer.
> 
> ## Design
> - Boards: 48, 41, 24. Files in [`design/boards/`](https://github.com/daiyanze/breaker-delta/tree/develop/design/boards): `Consent2.dc.html`, `Privacy2.dc.html`, `Admin2.dc.html`. The index is in [`design/README.md`](https://github.com/daiyanze/breaker-delta/tree/develop/design/README.md).
> - Live copies, owner only: [canvas](https://claude.ai/artifact/JgaVWBaLnLKMfiibiMgrgB), [design system](https://claude.ai/artifact/JQu8jRY2BDFFYU5F1zLfXf).
> - Take colour, type size and spacing from the design system's tokens; do not hard-code values.
> - The boards were never rendered and checked. Where a board and the design system's written description disagree, follow the design system and note it here. Data on the boards is sample data. Read `design/README.md` first.
> 
> ## Acceptance criteria
> - [ ] Before the visitor answers, Google Analytics is not loaded and no cookie is written.
> - [ ] After No thanks it is never loaded.
> - [ ] The answer is remembered in the browser for 6 months, then asked again; it can be changed from the footer link.
> - [ ] When the browser sends Do Not Track or GPC, Google Analytics is not loaded and the bar is not shown; Umami and Plausible still count.
> - [ ] With only Umami or Plausible on, no bar appears.
> - [ ] The bar covers no content and has no overlay.
> - [ ] The built-in Do Not Track options of Umami and Plausible stay off.
> - [ ] All three tools are off by default; a local install loads none unless the user turns one on.
> - [ ] The switches and IDs are settings validated by the settings contract (ADR 0008).
> - [ ] Matches the boards at desktop and phone widths.
> - [ ] Correct in light and dark themes.
> - [ ] No horizontal scrollbar.
> 
> ## Depends on
> - UI-08 (#111)
> - UI-37 (#140)
> - UI-47 (#150)
> - #162 for its data: build against the read contracts and fixtures. It does not need the pipeline or the database.
> 
> ## Related
> No existing issue covers analytics. The repository's PRIVACY.md will need to match.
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

`bun test`

## Passed

### 1-nothing-before-answer.mjs: pass

Before, at the lock (1):
```
FAIL: Google Analytics or a cookie before the visitor answers: the Settings tab has no switch and ID field for Umami; the Settings tab has no switch and ID field for Plausible; the Settings tab has no switch and ID field for Google Analytics
```
Now (0):
```
PASS: with all three tools on, 3 public pages show the choice bar, ask for no Google Analytics and hold no cookie before an answer; Allow then loads Google Analytics
```

### 10-matches-boards.mjs: pass

Before, at the lock (1):
```
FAIL: the bar, the footer link and the Settings rows against the boards: the Settings tab has no switch and ID field for Umami; the Settings tab has no switch and ID field for Plausible; the Settings tab has no switch and ID field for Google Analytics
```
Now (0):
```
PASS: at 1440 and 390 pixels the bar is a full-width "Cookie choice" region at the window's bottom with a top rule, two equal buttons of one style, a privacy link and the place after the skip link; the footer link names the answer; Settings shows each tool's field and switch; pictures: /private/tmp/claude-501/s/758068079866/scratchpad/wt-analytics/evidence/analytics/10-matches-boards.mjs/analytics-boards-bar-desktop.png, /private/tmp/claude-501/s/758068079866/scratchpad/wt-analytics/evidence/analytics/10-matches-boards.mjs/analytics-boards-footer-desktop.png, /private/tmp/claude-501/s/758068079866/scratchpad/wt-analytics/evidence/analytics/10-matches-boards.mjs/analytics-boards-settings-desktop.png, /private/tmp/claude-501/s/758068079866/scratchpad/wt-analytics/evidence/analytics/10-matches-boards.mjs/analytics-boards-bar-phone.png, /private/tmp/claude-501/s/758068079866/scratchpad/wt-analytics/evidence/analytics/10-matches-boards.mjs/analytics-boards-footer-phone.png, /private/tmp/claude-501/s/758068079866/scratchpad/wt-analytics/evidence/analytics/10-matches-boards.mjs/analytics-boards-settings-phone.png
```
![analytics-boards-bar-desktop.png](analytics/10-matches-boards.mjs/analytics-boards-bar-desktop.png)
![analytics-boards-bar-phone.png](analytics/10-matches-boards.mjs/analytics-boards-bar-phone.png)
![analytics-boards-footer-desktop.png](analytics/10-matches-boards.mjs/analytics-boards-footer-desktop.png)
![analytics-boards-footer-phone.png](analytics/10-matches-boards.mjs/analytics-boards-footer-phone.png)
![analytics-boards-settings-desktop.png](analytics/10-matches-boards.mjs/analytics-boards-settings-desktop.png)
![analytics-boards-settings-phone.png](analytics/10-matches-boards.mjs/analytics-boards-settings-phone.png)

### 11-themes.mjs: pass

Before, at the lock (1):
```
FAIL: the bar, the footer link and the Settings rows in light and dark themes: the Settings tab has no switch and ID field for Umami; the Settings tab has no switch and ID field for Plausible; the Settings tab has no switch and ID field for Google Analytics
```
Now (0):
```
PASS: in light and dark themes at 1440 and 390 pixels the page and the bar follow the theme, the bar's and footer link's texts meet AA, its buttons stand out 3:1, and the Settings rows for the three tools meet AA with fields and switches at 3:1; pictures: /private/tmp/claude-501/s/758068079866/scratchpad/wt-analytics/evidence/analytics/11-themes.mjs/analytics-theme-bar-light-desktop.png, /private/tmp/claude-501/s/758068079866/scratchpad/wt-analytics/evidence/analytics/11-themes.mjs/analytics-theme-settings-light-desktop.png, /private/tmp/claude-501/s/758068079866/scratchpad/wt-analytics/evidence/analytics/11-themes.mjs/analytics-theme-bar-light-phone.png, /private/tmp/claude-501/s/758068079866/scratchpad/wt-analytics/evidence/analytics/11-themes.mjs/analytics-theme-settings-light-phone.png, /private/tmp/claude-501/s/758068079866/scratchpad/wt-analytics/evidence/analytics/11-themes.mjs/analytics-theme-bar-dark-desktop.png, /private/tmp/claude-501/s/758068079866/scratchpad/wt-analytics/evidence/analytics/11-themes.mjs/analytics-theme-settings-dark-desktop.png, /private/tmp/claude-501/s/758068079866/scratchpad/wt-analytics/evidence/analytics/11-themes.mjs/analytics-theme-bar-dark-phone.png, /private/tmp/claude-501/s/758068079866/scratchpad/wt-analytics/evidence/analytics/11-themes.mjs/analytics-theme-settings-dark-phone.png
```
![analytics-theme-bar-dark-desktop.png](analytics/11-themes.mjs/analytics-theme-bar-dark-desktop.png)
![analytics-theme-bar-dark-phone.png](analytics/11-themes.mjs/analytics-theme-bar-dark-phone.png)
![analytics-theme-bar-light-desktop.png](analytics/11-themes.mjs/analytics-theme-bar-light-desktop.png)
![analytics-theme-bar-light-phone.png](analytics/11-themes.mjs/analytics-theme-bar-light-phone.png)
![analytics-theme-settings-dark-desktop.png](analytics/11-themes.mjs/analytics-theme-settings-dark-desktop.png)
![analytics-theme-settings-dark-phone.png](analytics/11-themes.mjs/analytics-theme-settings-dark-phone.png)
![analytics-theme-settings-light-desktop.png](analytics/11-themes.mjs/analytics-theme-settings-light-desktop.png)
![analytics-theme-settings-light-phone.png](analytics/11-themes.mjs/analytics-theme-settings-light-phone.png)

### 12-no-horizontal-scroll.mjs: pass

Before, at the lock (1):
```
FAIL: a horizontal scrollbar with the bar or the Settings rows: the Settings tab has no switch and ID field for Umami; the Settings tab has no switch and ID field for Plausible; the Settings tab has no switch and ID field for Google Analytics
```
Now (0):
```
PASS: at 320, 390 and 1440 pixels, 3 public pages with the choice bar (shown and brought back) and the desk's Settings tab are no wider than the window
```

### 2-no-thanks-never.mjs: pass

Before, at the lock (1):
```
FAIL: Google Analytics after No thanks: the Settings tab has no switch and ID field for Umami; the Settings tab has no switch and ID field for Plausible; the Settings tab has no switch and ID field for Google Analytics
```
Now (0):
```
PASS: after No thanks the bar goes and Google Analytics is never asked for and sets no cookie, over 3 pages, a reload and a month later (control: Allow loads it)
```

### 3-remembered-six-months.mjs: pass

Before, at the lock (1):
```
FAIL: remembering the answer for 6 months and changing it from the footer: the Settings tab has no switch and ID field for Umami; the Settings tab has no switch and ID field for Plausible; the Settings tab has no switch and ID field for Google Analytics
```
Now (0):
```
PASS: Allow is kept across pages and 170 days, the bar asks again at 190 days, and the footer's Cookie choice link changes the answer to No thanks, after which Google Analytics is not asked for
```

### 4-dnt-gpc.mjs: pass

Before, at the lock (1):
```
FAIL: Do Not Track and GPC: the Settings tab has no switch and ID field for Umami; the Settings tab has no switch and ID field for Plausible; the Settings tab has no switch and ID field for Google Analytics
```
Now (0):
```
PASS: with Do Not Track or GPC, 3 public pages show no bar and ask for no Google Analytics, while Umami and Plausible load (control: no signal shows the bar)
```

### 5-no-bar-without-ga.mjs: pass

Before, at the lock (1):
```
FAIL: a choice bar without Google Analytics: the Settings tab has no switch and ID field for Umami; the Settings tab has no switch and ID field for Plausible; the Settings tab has no switch and ID field for Google Analytics
```
Now (0):
```
PASS: with only Umami, then only Plausible on, the tool loads on 3 public pages with no choice bar and no cookie (control: turning Google Analytics on shows the bar)
```

### 6-no-cover-no-overlay.mjs: pass

Before, at the lock (1):
```
FAIL: the bar covering content or laying an overlay: the Settings tab has no switch and ID field for Google Analytics
```
Now (0):
```
PASS: at 1440 and 390 pixels on two pages the bar has no overlay or modal, leaves the page clickable and scrolling, hides nothing at the end of the page and is under a third of the window high; pictures: /private/tmp/claude-501/s/758068079866/scratchpad/wt-analytics/evidence/analytics/6-no-cover-no-overlay.mjs/analytics-bar-desktop.png, /private/tmp/claude-501/s/758068079866/scratchpad/wt-analytics/evidence/analytics/6-no-cover-no-overlay.mjs/analytics-bar-phone.png
```
![analytics-bar-desktop.png](analytics/6-no-cover-no-overlay.mjs/analytics-bar-desktop.png)
![analytics-bar-phone.png](analytics/6-no-cover-no-overlay.mjs/analytics-bar-phone.png)

### 7-builtin-dnt-off.mjs: pass

Before, at the lock (1):
```
FAIL: the tools' built-in Do Not Track options: the Settings tab has no switch and ID field for Umami; the Settings tab has no switch and ID field for Plausible
```
Now (0):
```
PASS: Umami's and Plausible's script elements are on the page, with and without Do Not Track, and neither carries a Do Not Track option
```

### 8-off-by-default.mjs: pass

Before, at the lock (1):
```
FAIL: the tools' defaults on a local install: the Settings tab has no switch and ID field for Umami; the Settings tab has no switch and ID field for Plausible; the Settings tab has no switch and ID field for Google Analytics
```
Now (0):
```
PASS: a fresh local install shows Umami, Plausible and Google Analytics off in Settings, and 3 public pages load none of them, ask for nothing outside the site and show no bar
```

### 9-settings-contract.mjs: pass

Before, at the lock (1):
```
FAIL: the visit counters as settings under the settings contract: the Settings tab has no switch and ID field for Google Analytics
```
Now (0):
```
PASS: a markup ID is refused and stores nothing; valid IDs and the three switches are stored in the settings row, pass SettingsSchema, which refuses a bad ID or a non-boolean switch and defaults every switch to false
```
