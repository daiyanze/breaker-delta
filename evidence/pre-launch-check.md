# Evidence: pre-launch-check

**pass** · 3 of 3 checks pass · head 4870aa2a · plan 4a8be5a · lock f6d77371c80c
2026-12-06T13:12:41.148Z · onus 0.10.0 · node v26.7.0 · runtime unknown · model unknown

## No check proves these

- not verified: Text contrast is at least 4.5:1. Check 1 computes each text's colour against the background colours behind it (and, for SVG text, the shape drawn under it); text over a background image or a gradient is not judged, and a background drawn by a sibling element rather than an ancestor is not seen. The mail pages are seen in English only.
- not verified: Everything clickable is at least 44px and has a visible focus. Check 2 leaves out links inside running text (WCAG 2.5.5's inline exception, a reading of "everything"); focus is checked in English at 1440 px only, and a tab or radio reached only with arrow keys is counted with its group, not pictured.
- not covered: From 320px to 1920px wide there is no horizontal scrollbar. This already holds before the work, so it has no locked check (a locked check must fail first). A check run on 2026-12-06 against this tree (local mode, busy fixtures, headless Chromium) opened every public page and the desk in en/zh/ja and the four mail pages at 14 widths from 320 to 1920 px, light theme. It found no page wider than its window, nothing that scrolled sideways, and no element with a sideways scrollbar of its own: 980 page views, PASS.
- not verified: On an ordinary phone network the front page shows the lead headline within 2.5 seconds. Check 3 throttles network and CPU in Chromium on this machine, through a local gzip proxy that stands in for the hosted edge; it is not a real phone or the hosted Worker, and the CPU slowdown is relative to the machine running it.
- not verified: Compare each page with its board. Check 1 saves a full-page picture of every page view (light and dark, 1440 and 390 px, three languages) in $ONUS_PICTURES for a person to compare; no check compares them with the boards.
- not verified: Go through with the keyboard. Check 2 presses Tab through every page in English and checks that every clickable thing is reached and shows focus; it does not use the things it reaches (open menus, submit forms) by keyboard.
- not covered: Go through the front page and the topic page with a screen reader.
- not covered: Go through with reduced motion on. This already holds before the work; see the next line for the run.
- not verified: Measure load speed of the front page and the topic page. Check 3 measures the front page only; the topic page's load speed is not measured.
- not covered: With reduced motion on, all 9 items in the design system's chart-and-motion list stand still. This already holds before the work, so it has no locked check. A check run on 2026-12-06 against this tree found each item on the busy front page at 1440 and 390 px by the part of the page that draws it (class names from `packages/ui`). It first proved each item moves with motion allowed, after its trigger: load, hover on the stamp, a click and a double-click on the cat, or opening the Earlier drawer. With `prefers-reduced-motion: reduce` it then found no running animation and three matching pictures over 3 s. It also opened 26 en pages at 1440 px with reduced motion on: no running animation, and the window unchanged over 2 s. Result: 24 item views and 26 pages, PASS. A copy with reduced motion switched off failed on all 9 items, so the check could see motion.
- not covered: The last UI issue: go through every page before launch.
- not covered: Take colour, type size and spacing from the design system's tokens; do not hard-code values.
- not covered: The boards were never rendered and checked.
- not covered: Where a board and the design system's written description disagree, follow the design system and note it here.
- not covered: Data on the boards is sample data.
- not covered: Read `design/README.md` first.
- not covered: Live copies, owner only: canvas, design system.
- not covered: All other UI issues (#104 to #140, #142 to #157).
- not covered: Related: #72.
- not covered: Acceptance criteria met
- not covered: `bun run check` passes
- not covered: Rule changes are tested
- not covered: No invariant in `CLAUDE.md` is broken
- not covered: issues 141 148 149 150 156 157，这个几个 UI issue 如果还没完成，请直接开工。你有 开 PR 和 合并 PR 的权限

## Request

> # Request
> 
> The owner, word for word:
> 
> > issues 141 148 149 150 156 157，这个几个 UI issue 如果还没完成，请直接开工。你有 开 PR 和 合并 PR 的权限
> 
> This sprint is issue #141. Its title and body, word for word:
> 
> # [UI-38] Pre-launch check (#141)
> 
> ## Summary
> The last UI issue: go through every page before launch.
> 
> ## What to build
> Compare each page with its board. Go through with the keyboard. Go through the front page and the topic page with a screen reader. Go through with reduced motion on. Measure load speed of the front page and the topic page.
> 
> ## Design
> - Boards: All boards. Files in [`design/boards/`](https://github.com/daiyanze/breaker-delta/tree/develop/design/boards). The index is in [`design/README.md`](https://github.com/daiyanze/breaker-delta/tree/develop/design/README.md).
> - Live copies, owner only: [canvas](https://claude.ai/artifact/JgaVWBaLnLKMfiibiMgrgB), [design system](https://claude.ai/artifact/JQu8jRY2BDFFYU5F1zLfXf).
> - Take colour, type size and spacing from the design system's tokens; do not hard-code values.
> - The boards were never rendered and checked. Where a board and the design system's written description disagree, follow the design system and note it here. Data on the boards is sample data. Read `design/README.md` first.
> 
> ## Acceptance criteria
> - [ ] Text contrast is at least 4.5:1.
> - [ ] Everything clickable is at least 44px and has a visible focus.
> - [ ] With reduced motion on, all 9 items in the design system's chart-and-motion list stand still.
> - [ ] From 320px to 1920px wide there is no horizontal scrollbar.
> - [ ] On an ordinary phone network the front page shows the lead headline within 2.5 seconds.
> 
> ## Depends on
> All other UI issues (#104 to #140, #142 to #157).
> 
> ## Related
> Related: #72.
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

### 1-text-contrast.mjs: pass

Before, at the lock (1):
```
FAIL: 6 text(s) under 4.5:1: desk settings history (en, dark, 1440px): "Save settings" (BUTTON) is 4.39:1 (rgb(239, 233, 216) on rgb(107, 107, 107)) ; desk settings history (zh, dark, 1440px): "保存设置" (BUTTON) is 4.39:1 (rgb(239, 233, 216) on rgb(107, 107, 107)) ; desk settings history (ja, dark, 1440px): "設定を保存" (BUTTON) is 4.39:1 (rgb(239, 233, 216) on rgb(107, 107, 107)) ; desk settings history (en, dark, 390px): "Save settings" (BUTTON) is 4.39:1 (rgb(239, 233, 216) on rgb(107, 107, 107)) ; desk settings history (zh, dark, 390px): "保存设置" (BUTTON) is 4.39:1 (rgb(239, 233, 216) on rgb(107, 107, 107)) ; desk settings history (ja, dark, 390px): "設定を保存" (BUTTON) is 4.39:1 (rgb(239, 233, 216) on rgb(107, 107, 107))
```
Now (0):
```
PASS: all 18790 texts on 280 page views (every public page in en/zh/ja, the mail pages, the desk in en/zh/ja; light and dark; 1440 and 390 px) have a contrast of at least 4.5:1
```
![desk-desk_corrections_tab-en-dark-1440.png](pre-launch-check/1-text-contrast.mjs/desk-desk_corrections_tab-en-dark-1440.png)
![desk-desk_corrections_tab-en-dark-390.png](pre-launch-check/1-text-contrast.mjs/desk-desk_corrections_tab-en-dark-390.png)
![desk-desk_corrections_tab-en-light-1440.png](pre-launch-check/1-text-contrast.mjs/desk-desk_corrections_tab-en-light-1440.png)
![desk-desk_corrections_tab-en-light-390.png](pre-launch-check/1-text-contrast.mjs/desk-desk_corrections_tab-en-light-390.png)
![desk-desk_corrections_tab-ja-dark-1440.png](pre-launch-check/1-text-contrast.mjs/desk-desk_corrections_tab-ja-dark-1440.png)
![desk-desk_corrections_tab-ja-dark-390.png](pre-launch-check/1-text-contrast.mjs/desk-desk_corrections_tab-ja-dark-390.png)
![desk-desk_corrections_tab-ja-light-1440.png](pre-launch-check/1-text-contrast.mjs/desk-desk_corrections_tab-ja-light-1440.png)
![desk-desk_corrections_tab-ja-light-390.png](pre-launch-check/1-text-contrast.mjs/desk-desk_corrections_tab-ja-light-390.png)
![desk-desk_corrections_tab-zh-dark-1440.png](pre-launch-check/1-text-contrast.mjs/desk-desk_corrections_tab-zh-dark-1440.png)
![desk-desk_corrections_tab-zh-dark-390.png](pre-launch-check/1-text-contrast.mjs/desk-desk_corrections_tab-zh-dark-390.png)
![desk-desk_corrections_tab-zh-light-1440.png](pre-launch-check/1-text-contrast.mjs/desk-desk_corrections_tab-zh-light-1440.png)
![desk-desk_corrections_tab-zh-light-390.png](pre-launch-check/1-text-contrast.mjs/desk-desk_corrections_tab-zh-light-390.png)
![desk-desk_scans_tab-en-dark-1440.png](pre-launch-check/1-text-contrast.mjs/desk-desk_scans_tab-en-dark-1440.png)
![desk-desk_scans_tab-en-dark-390.png](pre-launch-check/1-text-contrast.mjs/desk-desk_scans_tab-en-dark-390.png)
![desk-desk_scans_tab-en-light-1440.png](pre-launch-check/1-text-contrast.mjs/desk-desk_scans_tab-en-light-1440.png)
![desk-desk_scans_tab-en-light-390.png](pre-launch-check/1-text-contrast.mjs/desk-desk_scans_tab-en-light-390.png)
![desk-desk_scans_tab-ja-dark-1440.png](pre-launch-check/1-text-contrast.mjs/desk-desk_scans_tab-ja-dark-1440.png)
![desk-desk_scans_tab-ja-dark-390.png](pre-launch-check/1-text-contrast.mjs/desk-desk_scans_tab-ja-dark-390.png)
![desk-desk_scans_tab-ja-light-1440.png](pre-launch-check/1-text-contrast.mjs/desk-desk_scans_tab-ja-light-1440.png)
![desk-desk_scans_tab-ja-light-390.png](pre-launch-check/1-text-contrast.mjs/desk-desk_scans_tab-ja-light-390.png)
![desk-desk_scans_tab-zh-dark-1440.png](pre-launch-check/1-text-contrast.mjs/desk-desk_scans_tab-zh-dark-1440.png)
![desk-desk_scans_tab-zh-dark-390.png](pre-launch-check/1-text-contrast.mjs/desk-desk_scans_tab-zh-dark-390.png)
![desk-desk_scans_tab-zh-light-1440.png](pre-launch-check/1-text-contrast.mjs/desk-desk_scans_tab-zh-light-1440.png)
![desk-desk_scans_tab-zh-light-390.png](pre-launch-check/1-text-contrast.mjs/desk-desk_scans_tab-zh-light-390.png)
![desk-desk_settings_history-en-dark-1440.png](pre-launch-check/1-text-contrast.mjs/desk-desk_settings_history-en-dark-1440.png)
![desk-desk_settings_history-en-dark-390.png](pre-launch-check/1-text-contrast.mjs/desk-desk_settings_history-en-dark-390.png)
![desk-desk_settings_history-en-light-1440.png](pre-launch-check/1-text-contrast.mjs/desk-desk_settings_history-en-light-1440.png)
![desk-desk_settings_history-en-light-390.png](pre-launch-check/1-text-contrast.mjs/desk-desk_settings_history-en-light-390.png)
![desk-desk_settings_history-ja-dark-1440.png](pre-launch-check/1-text-contrast.mjs/desk-desk_settings_history-ja-dark-1440.png)
![desk-desk_settings_history-ja-dark-390.png](pre-launch-check/1-text-contrast.mjs/desk-desk_settings_history-ja-dark-390.png)
![desk-desk_settings_history-ja-light-1440.png](pre-launch-check/1-text-contrast.mjs/desk-desk_settings_history-ja-light-1440.png)
![desk-desk_settings_history-ja-light-390.png](pre-launch-check/1-text-contrast.mjs/desk-desk_settings_history-ja-light-390.png)
![desk-desk_settings_history-zh-dark-1440.png](pre-launch-check/1-text-contrast.mjs/desk-desk_settings_history-zh-dark-1440.png)
![desk-desk_settings_history-zh-dark-390.png](pre-launch-check/1-text-contrast.mjs/desk-desk_settings_history-zh-dark-390.png)
![desk-desk_settings_history-zh-light-1440.png](pre-launch-check/1-text-contrast.mjs/desk-desk_settings_history-zh-light-1440.png)
![desk-desk_settings_history-zh-light-390.png](pre-launch-check/1-text-contrast.mjs/desk-desk_settings_history-zh-light-390.png)
![desk-desk_settings_tab-en-dark-1440.png](pre-launch-check/1-text-contrast.mjs/desk-desk_settings_tab-en-dark-1440.png)
![desk-desk_settings_tab-en-dark-390.png](pre-launch-check/1-text-contrast.mjs/desk-desk_settings_tab-en-dark-390.png)
![desk-desk_settings_tab-en-light-1440.png](pre-launch-check/1-text-contrast.mjs/desk-desk_settings_tab-en-light-1440.png)
![desk-desk_settings_tab-en-light-390.png](pre-launch-check/1-text-contrast.mjs/desk-desk_settings_tab-en-light-390.png)
![desk-desk_settings_tab-ja-dark-1440.png](pre-launch-check/1-text-contrast.mjs/desk-desk_settings_tab-ja-dark-1440.png)
![desk-desk_settings_tab-ja-dark-390.png](pre-launch-check/1-text-contrast.mjs/desk-desk_settings_tab-ja-dark-390.png)
![desk-desk_settings_tab-ja-light-1440.png](pre-launch-check/1-text-contrast.mjs/desk-desk_settings_tab-ja-light-1440.png)
![desk-desk_settings_tab-ja-light-390.png](pre-launch-check/1-text-contrast.mjs/desk-desk_settings_tab-ja-light-390.png)
![desk-desk_settings_tab-zh-dark-1440.png](pre-launch-check/1-text-contrast.mjs/desk-desk_settings_tab-zh-dark-1440.png)
![desk-desk_settings_tab-zh-dark-390.png](pre-launch-check/1-text-contrast.mjs/desk-desk_settings_tab-zh-dark-390.png)
![desk-desk_settings_tab-zh-light-1440.png](pre-launch-check/1-text-contrast.mjs/desk-desk_settings_tab-zh-light-1440.png)
![desk-desk_settings_tab-zh-light-390.png](pre-launch-check/1-text-contrast.mjs/desk-desk_settings_tab-zh-light-390.png)
![desk-desk_topics_tab-en-dark-1440.png](pre-launch-check/1-text-contrast.mjs/desk-desk_topics_tab-en-dark-1440.png)
![desk-desk_topics_tab-en-dark-390.png](pre-launch-check/1-text-contrast.mjs/desk-desk_topics_tab-en-dark-390.png)
![desk-desk_topics_tab-en-light-1440.png](pre-launch-check/1-text-contrast.mjs/desk-desk_topics_tab-en-light-1440.png)
![desk-desk_topics_tab-en-light-390.png](pre-launch-check/1-text-contrast.mjs/desk-desk_topics_tab-en-light-390.png)
![desk-desk_topics_tab-ja-dark-1440.png](pre-launch-check/1-text-contrast.mjs/desk-desk_topics_tab-ja-dark-1440.png)
![desk-desk_topics_tab-ja-dark-390.png](pre-launch-check/1-text-contrast.mjs/desk-desk_topics_tab-ja-dark-390.png)
![desk-desk_topics_tab-ja-light-1440.png](pre-launch-check/1-text-contrast.mjs/desk-desk_topics_tab-ja-light-1440.png)
![desk-desk_topics_tab-ja-light-390.png](pre-launch-check/1-text-contrast.mjs/desk-desk_topics_tab-ja-light-390.png)
![desk-desk_topics_tab-zh-dark-1440.png](pre-launch-check/1-text-contrast.mjs/desk-desk_topics_tab-zh-dark-1440.png)
![desk-desk_topics_tab-zh-dark-390.png](pre-launch-check/1-text-contrast.mjs/desk-desk_topics_tab-zh-dark-390.png)
![desk-desk_topics_tab-zh-light-1440.png](pre-launch-check/1-text-contrast.mjs/desk-desk_topics_tab-zh-light-1440.png)
![desk-desk_topics_tab-zh-light-390.png](pre-launch-check/1-text-contrast.mjs/desk-desk_topics_tab-zh-light-390.png)
![desk-desk_verdicts_page-en-dark-1440.png](pre-launch-check/1-text-contrast.mjs/desk-desk_verdicts_page-en-dark-1440.png)
![desk-desk_verdicts_page-en-dark-390.png](pre-launch-check/1-text-contrast.mjs/desk-desk_verdicts_page-en-dark-390.png)
![desk-desk_verdicts_page-en-light-1440.png](pre-launch-check/1-text-contrast.mjs/desk-desk_verdicts_page-en-light-1440.png)
![desk-desk_verdicts_page-en-light-390.png](pre-launch-check/1-text-contrast.mjs/desk-desk_verdicts_page-en-light-390.png)
![desk-desk_verdicts_page-ja-dark-1440.png](pre-launch-check/1-text-contrast.mjs/desk-desk_verdicts_page-ja-dark-1440.png)
![desk-desk_verdicts_page-ja-dark-390.png](pre-launch-check/1-text-contrast.mjs/desk-desk_verdicts_page-ja-dark-390.png)
![desk-desk_verdicts_page-ja-light-1440.png](pre-launch-check/1-text-contrast.mjs/desk-desk_verdicts_page-ja-light-1440.png)
![desk-desk_verdicts_page-ja-light-390.png](pre-launch-check/1-text-contrast.mjs/desk-desk_verdicts_page-ja-light-390.png)
![desk-desk_verdicts_page-zh-dark-1440.png](pre-launch-check/1-text-contrast.mjs/desk-desk_verdicts_page-zh-dark-1440.png)
![desk-desk_verdicts_page-zh-dark-390.png](pre-launch-check/1-text-contrast.mjs/desk-desk_verdicts_page-zh-dark-390.png)
![desk-desk_verdicts_page-zh-light-1440.png](pre-launch-check/1-text-contrast.mjs/desk-desk_verdicts_page-zh-light-1440.png)
![desk-desk_verdicts_page-zh-light-390.png](pre-launch-check/1-text-contrast.mjs/desk-desk_verdicts_page-zh-light-390.png)
![desk-desk_verdicts_tab-en-dark-1440.png](pre-launch-check/1-text-contrast.mjs/desk-desk_verdicts_tab-en-dark-1440.png)
![desk-desk_verdicts_tab-en-dark-390.png](pre-launch-check/1-text-contrast.mjs/desk-desk_verdicts_tab-en-dark-390.png)
![desk-desk_verdicts_tab-en-light-1440.png](pre-launch-check/1-text-contrast.mjs/desk-desk_verdicts_tab-en-light-1440.png)
![desk-desk_verdicts_tab-en-light-390.png](pre-launch-check/1-text-contrast.mjs/desk-desk_verdicts_tab-en-light-390.png)
![desk-desk_verdicts_tab-ja-dark-1440.png](pre-launch-check/1-text-contrast.mjs/desk-desk_verdicts_tab-ja-dark-1440.png)
![desk-desk_verdicts_tab-ja-dark-390.png](pre-launch-check/1-text-contrast.mjs/desk-desk_verdicts_tab-ja-dark-390.png)
![desk-desk_verdicts_tab-ja-light-1440.png](pre-launch-check/1-text-contrast.mjs/desk-desk_verdicts_tab-ja-light-1440.png)
![desk-desk_verdicts_tab-ja-light-390.png](pre-launch-check/1-text-contrast.mjs/desk-desk_verdicts_tab-ja-light-390.png)
![desk-desk_verdicts_tab-zh-dark-1440.png](pre-launch-check/1-text-contrast.mjs/desk-desk_verdicts_tab-zh-dark-1440.png)
![desk-desk_verdicts_tab-zh-dark-390.png](pre-launch-check/1-text-contrast.mjs/desk-desk_verdicts_tab-zh-dark-390.png)
![desk-desk_verdicts_tab-zh-light-1440.png](pre-launch-check/1-text-contrast.mjs/desk-desk_verdicts_tab-zh-light-1440.png)
![desk-desk_verdicts_tab-zh-light-390.png](pre-launch-check/1-text-contrast.mjs/desk-desk_verdicts_tab-zh-light-390.png)
![mail-confirm_link_expired-en-dark-1440.png](pre-launch-check/1-text-contrast.mjs/mail-confirm_link_expired-en-dark-1440.png)
![mail-confirm_link_expired-en-dark-390.png](pre-launch-check/1-text-contrast.mjs/mail-confirm_link_expired-en-dark-390.png)
![mail-confirm_link_expired-en-light-1440.png](pre-launch-check/1-text-contrast.mjs/mail-confirm_link_expired-en-light-1440.png)
![mail-confirm_link_expired-en-light-390.png](pre-launch-check/1-text-contrast.mjs/mail-confirm_link_expired-en-light-390.png)
![mail-subscription_confirmed-en-dark-1440.png](pre-launch-check/1-text-contrast.mjs/mail-subscription_confirmed-en-dark-1440.png)
![mail-subscription_confirmed-en-dark-390.png](pre-launch-check/1-text-contrast.mjs/mail-subscription_confirmed-en-dark-390.png)
![mail-subscription_confirmed-en-light-1440.png](pre-launch-check/1-text-contrast.mjs/mail-subscription_confirmed-en-light-1440.png)
![mail-subscription_confirmed-en-light-390.png](pre-launch-check/1-text-contrast.mjs/mail-subscription_confirmed-en-light-390.png)
![mail-subscription_preferences-en-dark-1440.png](pre-launch-check/1-text-contrast.mjs/mail-subscription_preferences-en-dark-1440.png)
![mail-subscription_preferences-en-dark-390.png](pre-launch-check/1-text-contrast.mjs/mail-subscription_preferences-en-dark-390.png)
![mail-subscription_preferences-en-light-1440.png](pre-launch-check/1-text-contrast.mjs/mail-subscription_preferences-en-light-1440.png)
![mail-subscription_preferences-en-light-390.png](pre-launch-check/1-text-contrast.mjs/mail-subscription_preferences-en-light-390.png)
![mail-unsubscribed-en-dark-1440.png](pre-launch-check/1-text-contrast.mjs/mail-unsubscribed-en-dark-1440.png)
![mail-unsubscribed-en-dark-390.png](pre-launch-check/1-text-contrast.mjs/mail-unsubscribed-en-dark-390.png)
![mail-unsubscribed-en-light-1440.png](pre-launch-check/1-text-contrast.mjs/mail-unsubscribed-en-light-1440.png)
![mail-unsubscribed-en-light-390.png](pre-launch-check/1-text-contrast.mjs/mail-unsubscribed-en-light-390.png)
![public-about-en-dark-1440.png](pre-launch-check/1-text-contrast.mjs/public-about-en-dark-1440.png)
![public-about-en-dark-390.png](pre-launch-check/1-text-contrast.mjs/public-about-en-dark-390.png)
![public-about-en-light-1440.png](pre-launch-check/1-text-contrast.mjs/public-about-en-light-1440.png)
![public-about-en-light-390.png](pre-launch-check/1-text-contrast.mjs/public-about-en-light-390.png)
![public-about-ja-dark-1440.png](pre-launch-check/1-text-contrast.mjs/public-about-ja-dark-1440.png)
![public-about-ja-dark-390.png](pre-launch-check/1-text-contrast.mjs/public-about-ja-dark-390.png)
![public-about-ja-light-1440.png](pre-launch-check/1-text-contrast.mjs/public-about-ja-light-1440.png)
![public-about-ja-light-390.png](pre-launch-check/1-text-contrast.mjs/public-about-ja-light-390.png)
![public-about-zh-dark-1440.png](pre-launch-check/1-text-contrast.mjs/public-about-zh-dark-1440.png)
![public-about-zh-dark-390.png](pre-launch-check/1-text-contrast.mjs/public-about-zh-dark-390.png)
![public-about-zh-light-1440.png](pre-launch-check/1-text-contrast.mjs/public-about-zh-light-1440.png)
![public-about-zh-light-390.png](pre-launch-check/1-text-contrast.mjs/public-about-zh-light-390.png)
![public-changes-en-dark-1440.png](pre-launch-check/1-text-contrast.mjs/public-changes-en-dark-1440.png)
![public-changes-en-dark-390.png](pre-launch-check/1-text-contrast.mjs/public-changes-en-dark-390.png)
![public-changes-en-light-1440.png](pre-launch-check/1-text-contrast.mjs/public-changes-en-light-1440.png)
![public-changes-en-light-390.png](pre-launch-check/1-text-contrast.mjs/public-changes-en-light-390.png)
![public-changes-ja-dark-1440.png](pre-launch-check/1-text-contrast.mjs/public-changes-ja-dark-1440.png)
![public-changes-ja-dark-390.png](pre-launch-check/1-text-contrast.mjs/public-changes-ja-dark-390.png)
![public-changes-ja-light-1440.png](pre-launch-check/1-text-contrast.mjs/public-changes-ja-light-1440.png)
![public-changes-ja-light-390.png](pre-launch-check/1-text-contrast.mjs/public-changes-ja-light-390.png)
![public-changes-zh-dark-1440.png](pre-launch-check/1-text-contrast.mjs/public-changes-zh-dark-1440.png)
![public-changes-zh-dark-390.png](pre-launch-check/1-text-contrast.mjs/public-changes-zh-dark-390.png)
![public-changes-zh-light-1440.png](pre-launch-check/1-text-contrast.mjs/public-changes-zh-light-1440.png)
![public-changes-zh-light-390.png](pre-launch-check/1-text-contrast.mjs/public-changes-zh-light-390.png)
![public-echoes-en-dark-1440.png](pre-launch-check/1-text-contrast.mjs/public-echoes-en-dark-1440.png)
![public-echoes-en-dark-390.png](pre-launch-check/1-text-contrast.mjs/public-echoes-en-dark-390.png)
![public-echoes-en-light-1440.png](pre-launch-check/1-text-contrast.mjs/public-echoes-en-light-1440.png)
![public-echoes-en-light-390.png](pre-launch-check/1-text-contrast.mjs/public-echoes-en-light-390.png)
![public-echoes-ja-dark-1440.png](pre-launch-check/1-text-contrast.mjs/public-echoes-ja-dark-1440.png)
![public-echoes-ja-dark-390.png](pre-launch-check/1-text-contrast.mjs/public-echoes-ja-dark-390.png)
![public-echoes-ja-light-1440.png](pre-launch-check/1-text-contrast.mjs/public-echoes-ja-light-1440.png)
![public-echoes-ja-light-390.png](pre-launch-check/1-text-contrast.mjs/public-echoes-ja-light-390.png)
![public-echoes-zh-dark-1440.png](pre-launch-check/1-text-contrast.mjs/public-echoes-zh-dark-1440.png)
![public-echoes-zh-dark-390.png](pre-launch-check/1-text-contrast.mjs/public-echoes-zh-dark-390.png)
![public-echoes-zh-light-1440.png](pre-launch-check/1-text-contrast.mjs/public-echoes-zh-light-1440.png)
![public-echoes-zh-light-390.png](pre-launch-check/1-text-contrast.mjs/public-echoes-zh-light-390.png)
![public-front_page-en-dark-1440.png](pre-launch-check/1-text-contrast.mjs/public-front_page-en-dark-1440.png)
![public-front_page-en-dark-390.png](pre-launch-check/1-text-contrast.mjs/public-front_page-en-dark-390.png)
![public-front_page-en-light-1440.png](pre-launch-check/1-text-contrast.mjs/public-front_page-en-light-1440.png)
![public-front_page-en-light-390.png](pre-launch-check/1-text-contrast.mjs/public-front_page-en-light-390.png)
![public-front_page-ja-dark-1440.png](pre-launch-check/1-text-contrast.mjs/public-front_page-ja-dark-1440.png)
![public-front_page-ja-dark-390.png](pre-launch-check/1-text-contrast.mjs/public-front_page-ja-dark-390.png)
![public-front_page-ja-light-1440.png](pre-launch-check/1-text-contrast.mjs/public-front_page-ja-light-1440.png)
![public-front_page-ja-light-390.png](pre-launch-check/1-text-contrast.mjs/public-front_page-ja-light-390.png)
![public-front_page-zh-dark-1440.png](pre-launch-check/1-text-contrast.mjs/public-front_page-zh-dark-1440.png)
![public-front_page-zh-dark-390.png](pre-launch-check/1-text-contrast.mjs/public-front_page-zh-dark-390.png)
![public-front_page-zh-light-1440.png](pre-launch-check/1-text-contrast.mjs/public-front_page-zh-light-1440.png)
![public-front_page-zh-light-390.png](pre-launch-check/1-text-contrast.mjs/public-front_page-zh-light-390.png)
![public-not_found-en-dark-1440.png](pre-launch-check/1-text-contrast.mjs/public-not_found-en-dark-1440.png)
![public-not_found-en-dark-390.png](pre-launch-check/1-text-contrast.mjs/public-not_found-en-dark-390.png)
![public-not_found-en-light-1440.png](pre-launch-check/1-text-contrast.mjs/public-not_found-en-light-1440.png)
![public-not_found-en-light-390.png](pre-launch-check/1-text-contrast.mjs/public-not_found-en-light-390.png)
![public-not_found-ja-dark-1440.png](pre-launch-check/1-text-contrast.mjs/public-not_found-ja-dark-1440.png)
![public-not_found-ja-dark-390.png](pre-launch-check/1-text-contrast.mjs/public-not_found-ja-dark-390.png)
![public-not_found-ja-light-1440.png](pre-launch-check/1-text-contrast.mjs/public-not_found-ja-light-1440.png)
![public-not_found-ja-light-390.png](pre-launch-check/1-text-contrast.mjs/public-not_found-ja-light-390.png)
![public-not_found-zh-dark-1440.png](pre-launch-check/1-text-contrast.mjs/public-not_found-zh-dark-1440.png)
![public-not_found-zh-dark-390.png](pre-launch-check/1-text-contrast.mjs/public-not_found-zh-dark-390.png)
![public-not_found-zh-light-1440.png](pre-launch-check/1-text-contrast.mjs/public-not_found-zh-light-1440.png)
![public-not_found-zh-light-390.png](pre-launch-check/1-text-contrast.mjs/public-not_found-zh-light-390.png)
![public-past_edition-en-dark-1440.png](pre-launch-check/1-text-contrast.mjs/public-past_edition-en-dark-1440.png)
![public-past_edition-en-dark-390.png](pre-launch-check/1-text-contrast.mjs/public-past_edition-en-dark-390.png)
![public-past_edition-en-light-1440.png](pre-launch-check/1-text-contrast.mjs/public-past_edition-en-light-1440.png)
![public-past_edition-en-light-390.png](pre-launch-check/1-text-contrast.mjs/public-past_edition-en-light-390.png)
![public-past_edition-ja-dark-1440.png](pre-launch-check/1-text-contrast.mjs/public-past_edition-ja-dark-1440.png)
![public-past_edition-ja-dark-390.png](pre-launch-check/1-text-contrast.mjs/public-past_edition-ja-dark-390.png)
![public-past_edition-ja-light-1440.png](pre-launch-check/1-text-contrast.mjs/public-past_edition-ja-light-1440.png)
![public-past_edition-ja-light-390.png](pre-launch-check/1-text-contrast.mjs/public-past_edition-ja-light-390.png)
![public-past_edition-zh-dark-1440.png](pre-launch-check/1-text-contrast.mjs/public-past_edition-zh-dark-1440.png)
![public-past_edition-zh-dark-390.png](pre-launch-check/1-text-contrast.mjs/public-past_edition-zh-dark-390.png)
![public-past_edition-zh-light-1440.png](pre-launch-check/1-text-contrast.mjs/public-past_edition-zh-light-1440.png)
![public-past_edition-zh-light-390.png](pre-launch-check/1-text-contrast.mjs/public-past_edition-zh-light-390.png)
![public-privacy-en-dark-1440.png](pre-launch-check/1-text-contrast.mjs/public-privacy-en-dark-1440.png)
![public-privacy-en-dark-390.png](pre-launch-check/1-text-contrast.mjs/public-privacy-en-dark-390.png)
![public-privacy-en-light-1440.png](pre-launch-check/1-text-contrast.mjs/public-privacy-en-light-1440.png)
![public-privacy-en-light-390.png](pre-launch-check/1-text-contrast.mjs/public-privacy-en-light-390.png)
![public-privacy-ja-dark-1440.png](pre-launch-check/1-text-contrast.mjs/public-privacy-ja-dark-1440.png)
![public-privacy-ja-dark-390.png](pre-launch-check/1-text-contrast.mjs/public-privacy-ja-dark-390.png)
![public-privacy-ja-light-1440.png](pre-launch-check/1-text-contrast.mjs/public-privacy-ja-light-1440.png)
![public-privacy-ja-light-390.png](pre-launch-check/1-text-contrast.mjs/public-privacy-ja-light-390.png)
![public-privacy-zh-dark-1440.png](pre-launch-check/1-text-contrast.mjs/public-privacy-zh-dark-1440.png)
![public-privacy-zh-dark-390.png](pre-launch-check/1-text-contrast.mjs/public-privacy-zh-dark-390.png)
![public-privacy-zh-light-1440.png](pre-launch-check/1-text-contrast.mjs/public-privacy-zh-light-1440.png)
![public-privacy-zh-light-390.png](pre-launch-check/1-text-contrast.mjs/public-privacy-zh-light-390.png)
![public-search-en-dark-1440.png](pre-launch-check/1-text-contrast.mjs/public-search-en-dark-1440.png)
![public-search-en-dark-390.png](pre-launch-check/1-text-contrast.mjs/public-search-en-dark-390.png)
![public-search-en-light-1440.png](pre-launch-check/1-text-contrast.mjs/public-search-en-light-1440.png)
![public-search-en-light-390.png](pre-launch-check/1-text-contrast.mjs/public-search-en-light-390.png)
![public-search-ja-dark-1440.png](pre-launch-check/1-text-contrast.mjs/public-search-ja-dark-1440.png)
![public-search-ja-dark-390.png](pre-launch-check/1-text-contrast.mjs/public-search-ja-dark-390.png)
![public-search-ja-light-1440.png](pre-launch-check/1-text-contrast.mjs/public-search-ja-light-1440.png)
![public-search-ja-light-390.png](pre-launch-check/1-text-contrast.mjs/public-search-ja-light-390.png)
![public-search-zh-dark-1440.png](pre-launch-check/1-text-contrast.mjs/public-search-zh-dark-1440.png)
![public-search-zh-dark-390.png](pre-launch-check/1-text-contrast.mjs/public-search-zh-dark-390.png)
![public-search-zh-light-1440.png](pre-launch-check/1-text-contrast.mjs/public-search-zh-light-1440.png)
![public-search-zh-light-390.png](pre-launch-check/1-text-contrast.mjs/public-search-zh-light-390.png)
![public-search_nothing_found-en-dark-1440.png](pre-launch-check/1-text-contrast.mjs/public-search_nothing_found-en-dark-1440.png)
![public-search_nothing_found-en-dark-390.png](pre-launch-check/1-text-contrast.mjs/public-search_nothing_found-en-dark-390.png)
![public-search_nothing_found-en-light-1440.png](pre-launch-check/1-text-contrast.mjs/public-search_nothing_found-en-light-1440.png)
![public-search_nothing_found-en-light-390.png](pre-launch-check/1-text-contrast.mjs/public-search_nothing_found-en-light-390.png)
![public-search_nothing_found-ja-dark-1440.png](pre-launch-check/1-text-contrast.mjs/public-search_nothing_found-ja-dark-1440.png)
![public-search_nothing_found-ja-dark-390.png](pre-launch-check/1-text-contrast.mjs/public-search_nothing_found-ja-dark-390.png)
![public-search_nothing_found-ja-light-1440.png](pre-launch-check/1-text-contrast.mjs/public-search_nothing_found-ja-light-1440.png)
![public-search_nothing_found-ja-light-390.png](pre-launch-check/1-text-contrast.mjs/public-search_nothing_found-ja-light-390.png)
![public-search_nothing_found-zh-dark-1440.png](pre-launch-check/1-text-contrast.mjs/public-search_nothing_found-zh-dark-1440.png)
![public-search_nothing_found-zh-dark-390.png](pre-launch-check/1-text-contrast.mjs/public-search_nothing_found-zh-dark-390.png)
![public-search_nothing_found-zh-light-1440.png](pre-launch-check/1-text-contrast.mjs/public-search_nothing_found-zh-light-1440.png)
![public-search_nothing_found-zh-light-390.png](pre-launch-check/1-text-contrast.mjs/public-search_nothing_found-zh-light-390.png)
![public-search_results-en-dark-1440.png](pre-launch-check/1-text-contrast.mjs/public-search_results-en-dark-1440.png)
![public-search_results-en-dark-390.png](pre-launch-check/1-text-contrast.mjs/public-search_results-en-dark-390.png)
![public-search_results-en-light-1440.png](pre-launch-check/1-text-contrast.mjs/public-search_results-en-light-1440.png)
![public-search_results-en-light-390.png](pre-launch-check/1-text-contrast.mjs/public-search_results-en-light-390.png)
![public-search_results-ja-dark-1440.png](pre-launch-check/1-text-contrast.mjs/public-search_results-ja-dark-1440.png)
![public-search_results-ja-dark-390.png](pre-launch-check/1-text-contrast.mjs/public-search_results-ja-dark-390.png)
![public-search_results-ja-light-1440.png](pre-launch-check/1-text-contrast.mjs/public-search_results-ja-light-1440.png)
![public-search_results-ja-light-390.png](pre-launch-check/1-text-contrast.mjs/public-search_results-ja-light-390.png)
![public-search_results-zh-dark-1440.png](pre-launch-check/1-text-contrast.mjs/public-search_results-zh-dark-1440.png)
![public-search_results-zh-dark-390.png](pre-launch-check/1-text-contrast.mjs/public-search_results-zh-dark-390.png)
![public-search_results-zh-light-1440.png](pre-launch-check/1-text-contrast.mjs/public-search_results-zh-light-1440.png)
![public-search_results-zh-light-390.png](pre-launch-check/1-text-contrast.mjs/public-search_results-zh-light-390.png)
![public-source_group-en-dark-1440.png](pre-launch-check/1-text-contrast.mjs/public-source_group-en-dark-1440.png)
![public-source_group-en-dark-390.png](pre-launch-check/1-text-contrast.mjs/public-source_group-en-dark-390.png)
![public-source_group-en-light-1440.png](pre-launch-check/1-text-contrast.mjs/public-source_group-en-light-1440.png)
![public-source_group-en-light-390.png](pre-launch-check/1-text-contrast.mjs/public-source_group-en-light-390.png)
![public-source_group-ja-dark-1440.png](pre-launch-check/1-text-contrast.mjs/public-source_group-ja-dark-1440.png)
![public-source_group-ja-dark-390.png](pre-launch-check/1-text-contrast.mjs/public-source_group-ja-dark-390.png)
![public-source_group-ja-light-1440.png](pre-launch-check/1-text-contrast.mjs/public-source_group-ja-light-1440.png)
![public-source_group-ja-light-390.png](pre-launch-check/1-text-contrast.mjs/public-source_group-ja-light-390.png)
![public-source_group-zh-dark-1440.png](pre-launch-check/1-text-contrast.mjs/public-source_group-zh-dark-1440.png)
![public-source_group-zh-dark-390.png](pre-launch-check/1-text-contrast.mjs/public-source_group-zh-dark-390.png)
![public-source_group-zh-light-1440.png](pre-launch-check/1-text-contrast.mjs/public-source_group-zh-light-1440.png)
![public-source_group-zh-light-390.png](pre-launch-check/1-text-contrast.mjs/public-source_group-zh-light-390.png)
![public-sources-en-dark-1440.png](pre-launch-check/1-text-contrast.mjs/public-sources-en-dark-1440.png)
![public-sources-en-dark-390.png](pre-launch-check/1-text-contrast.mjs/public-sources-en-dark-390.png)
![public-sources-en-light-1440.png](pre-launch-check/1-text-contrast.mjs/public-sources-en-light-1440.png)
![public-sources-en-light-390.png](pre-launch-check/1-text-contrast.mjs/public-sources-en-light-390.png)
![public-sources-ja-dark-1440.png](pre-launch-check/1-text-contrast.mjs/public-sources-ja-dark-1440.png)
![public-sources-ja-dark-390.png](pre-launch-check/1-text-contrast.mjs/public-sources-ja-dark-390.png)
![public-sources-ja-light-1440.png](pre-launch-check/1-text-contrast.mjs/public-sources-ja-light-1440.png)
![public-sources-ja-light-390.png](pre-launch-check/1-text-contrast.mjs/public-sources-ja-light-390.png)
![public-sources-zh-dark-1440.png](pre-launch-check/1-text-contrast.mjs/public-sources-zh-dark-1440.png)
![public-sources-zh-dark-390.png](pre-launch-check/1-text-contrast.mjs/public-sources-zh-dark-390.png)
![public-sources-zh-light-1440.png](pre-launch-check/1-text-contrast.mjs/public-sources-zh-light-1440.png)
![public-sources-zh-light-390.png](pre-launch-check/1-text-contrast.mjs/public-sources-zh-light-390.png)
![public-terms-en-dark-1440.png](pre-launch-check/1-text-contrast.mjs/public-terms-en-dark-1440.png)
![public-terms-en-dark-390.png](pre-launch-check/1-text-contrast.mjs/public-terms-en-dark-390.png)
![public-terms-en-light-1440.png](pre-launch-check/1-text-contrast.mjs/public-terms-en-light-1440.png)
![public-terms-en-light-390.png](pre-launch-check/1-text-contrast.mjs/public-terms-en-light-390.png)
![public-terms-ja-dark-1440.png](pre-launch-check/1-text-contrast.mjs/public-terms-ja-dark-1440.png)
![public-terms-ja-dark-390.png](pre-launch-check/1-text-contrast.mjs/public-terms-ja-dark-390.png)
![public-terms-ja-light-1440.png](pre-launch-check/1-text-contrast.mjs/public-terms-ja-light-1440.png)
![public-terms-ja-light-390.png](pre-launch-check/1-text-contrast.mjs/public-terms-ja-light-390.png)
![public-terms-zh-dark-1440.png](pre-launch-check/1-text-contrast.mjs/public-terms-zh-dark-1440.png)
![public-terms-zh-dark-390.png](pre-launch-check/1-text-contrast.mjs/public-terms-zh-dark-390.png)
![public-terms-zh-light-1440.png](pre-launch-check/1-text-contrast.mjs/public-terms-zh-light-1440.png)
![public-terms-zh-light-390.png](pre-launch-check/1-text-contrast.mjs/public-terms-zh-light-390.png)
![public-topic-en-dark-1440.png](pre-launch-check/1-text-contrast.mjs/public-topic-en-dark-1440.png)
![public-topic-en-dark-390.png](pre-launch-check/1-text-contrast.mjs/public-topic-en-dark-390.png)
![public-topic-en-light-1440.png](pre-launch-check/1-text-contrast.mjs/public-topic-en-light-1440.png)
![public-topic-en-light-390.png](pre-launch-check/1-text-contrast.mjs/public-topic-en-light-390.png)
![public-topic-ja-dark-1440.png](pre-launch-check/1-text-contrast.mjs/public-topic-ja-dark-1440.png)
![public-topic-ja-dark-390.png](pre-launch-check/1-text-contrast.mjs/public-topic-ja-dark-390.png)
![public-topic-ja-light-1440.png](pre-launch-check/1-text-contrast.mjs/public-topic-ja-light-1440.png)
![public-topic-ja-light-390.png](pre-launch-check/1-text-contrast.mjs/public-topic-ja-light-390.png)
![public-topic-zh-dark-1440.png](pre-launch-check/1-text-contrast.mjs/public-topic-zh-dark-1440.png)
![public-topic-zh-dark-390.png](pre-launch-check/1-text-contrast.mjs/public-topic-zh-dark-390.png)
![public-topic-zh-light-1440.png](pre-launch-check/1-text-contrast.mjs/public-topic-zh-light-1440.png)
![public-topic-zh-light-390.png](pre-launch-check/1-text-contrast.mjs/public-topic-zh-light-390.png)
![public-track_record-en-dark-1440.png](pre-launch-check/1-text-contrast.mjs/public-track_record-en-dark-1440.png)
![public-track_record-en-dark-390.png](pre-launch-check/1-text-contrast.mjs/public-track_record-en-dark-390.png)
![public-track_record-en-light-1440.png](pre-launch-check/1-text-contrast.mjs/public-track_record-en-light-1440.png)
![public-track_record-en-light-390.png](pre-launch-check/1-text-contrast.mjs/public-track_record-en-light-390.png)
![public-track_record-ja-dark-1440.png](pre-launch-check/1-text-contrast.mjs/public-track_record-ja-dark-1440.png)
![public-track_record-ja-dark-390.png](pre-launch-check/1-text-contrast.mjs/public-track_record-ja-dark-390.png)
![public-track_record-ja-light-1440.png](pre-launch-check/1-text-contrast.mjs/public-track_record-ja-light-1440.png)
![public-track_record-ja-light-390.png](pre-launch-check/1-text-contrast.mjs/public-track_record-ja-light-390.png)
![public-track_record-zh-dark-1440.png](pre-launch-check/1-text-contrast.mjs/public-track_record-zh-dark-1440.png)
![public-track_record-zh-dark-390.png](pre-launch-check/1-text-contrast.mjs/public-track_record-zh-dark-390.png)
![public-track_record-zh-light-1440.png](pre-launch-check/1-text-contrast.mjs/public-track_record-zh-light-1440.png)
![public-track_record-zh-light-390.png](pre-launch-check/1-text-contrast.mjs/public-track_record-zh-light-390.png)

### 2-targets-and-focus.mjs: pass

Before, at the lock (timeout):
```
(no output)
```
Now (0):
```
PASS: 3940 clickable things on every page (en/zh/ja, 1440 and 390 px) are at least 44x44 px where a pointer lands (30 links inside running text left out, as WCAG does); Tab reaches every one in en at 1440 px, light and dark, and each of 1494 looks different with keyboard focus
```

### 3-lead-headline-speed.mjs: pass

Before, at the lock (timeout):
```
(no output)
```
Now (0):
```
PASS: on Slow 4G (562.5 ms RTT, 1.47 Mbit/s) with a 4x slower CPU and an empty cache, the front page shows the lead headline within 2500 ms: en 2248 ms (runs 2240/2244/2248/2248/2288, by LCP); zh 2280 ms (runs 2260/2276/2280/2292/2296, by LCP); ja 2256 ms (runs 2240/2240/2256/2272/2376, by LCP)
```
