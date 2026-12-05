# Evidence: desk-tabs

**blocked: see BLOCKED.md** · 5 of 8 checks pass · head 09d8efa2+changes · plan f596c18 · lock 3b984e8a52bd
2026-12-05T15:58:00.678Z · onus 0.10.0 · node v26.7.0 · runtime unknown · model unknown

## No check proves these

- not verified: Settings: rows such as summary model and scan frequency, plus the switch and minimum interval of each source group (#76). Every check needs the rows on the Settings tab (scan frequency, the provider's name and model, and a switch and a minimum interval for each source group), and check 5 switches a group off. No check changes a group's minimum interval or the summary model through the tab.
- not verified: Topics: merge, split, retitle. Check 5 renames a topic from the Topics tab; merge, split and moving one echo are not done through the tab.
- not covered: Corrections: withdraw or correct a summary (#78). Checks 2 and 5 publish a correction; no check withdraws a summary through the tab.
- not verified: Rows in one settings group have the same content height (44px). Check 1 measures at 1440 pixels only, and finds rows from labelled controls; the phone width is for a person, from the pictures of check 6.
- not verified: An action that changes public content shows how it will look in public before it is submitted. Check 2 does a correction and an overruled verdict; confirming a verdict as proposed, withdrawing a summary and renaming a topic are not checked for a preview.
- not verified: Provider keys and other secrets are shown as references only; they are never stored in the settings table or written to logs (#42). Check 4 covers the provider key and the desk password in local mode, and the logs are the launcher's output; the proxy secret, Cloudflare Access and the Workers' logs on Cloudflare are not seen.
- not verified: Every action writes an audit record; writes go to `apps/pipeline` through the internal call (#74). Check 5 does five kinds of action in local mode, where the internal call is the pipeline's desk actions in process; the service binding on Cloudflare is not used, and actions it does not do (merge, split, move an echo, withdraw, a group's interval) are not seen.
- not verified: Matches the boards at desktop and phone widths. Check 6 measures what can be measured (44px controls on screen, right-aligned settings, dark buttons, the dashed italic ticket stub, the labelled search, framed scan badges); the rest of the likeness is for a person, from its pictures.
- not verified: Correct in light and dark themes. Check 7 measures the page's theme, text contrast and field contrast on all five tabs; the rest is for a person, from its pictures.
- not covered: What an editor does in the desk.
- not covered: Take colour, type size and spacing from the design system's tokens; do not hard-code values.
- not covered: The boards were never rendered and checked.
- not covered: Where a board and the design system's written description disagree, follow the design system and note it here.
- not covered: Data on the boards is sample data.
- not covered: Read `design/README.md` first.
- not covered: Live copies, owner only: canvas, design system.
- not covered: #162 for its data: build against the read contracts and fixtures.
- not covered: It does not need the pipeline or the database.
- not covered: Added #74 to Depends on: every action writes through its internal call.
- not covered: `bun run check` passes.
- not covered: Rule changes are tested.
- not covered: No invariant in `CLAUDE.md` is broken.

## Request

> # [UI-37] Content of the five desk tabs
> 
> ## Summary
> What an editor does in the desk.
> 
> ## What to build
> Settings: rows such as summary model and scan frequency, plus the switch and minimum interval of each source group (#76). Verdicts: rule on waves that are due. Topics: merge, split, retitle. Corrections: withdraw or correct a summary (#78). Scans: the scan log.
> 
> ## Design
> - Boards: 24. Files in [`design/boards/`](https://github.com/daiyanze/breaker-delta/tree/develop/design/boards): `Admin2.dc.html`. The index is in [`design/README.md`](https://github.com/daiyanze/breaker-delta/tree/develop/design/README.md).
> - Components: `design/system/components/DeskTabs/`, `design/system/components/TicketStub/`.
> - Live copies, owner only: [canvas](https://claude.ai/artifact/JgaVWBaLnLKMfiibiMgrgB), [design system](https://claude.ai/artifact/JQu8jRY2BDFFYU5F1zLfXf).
> - Take colour, type size and spacing from the design system's tokens; do not hard-code values.
> - The boards were never rendered and checked. Where a board and the design system's written description disagree, follow the design system and note it here. Data on the boards is sample data. Read `design/README.md` first.
> 
> ## Acceptance criteria
> - [ ] Rows in one settings group have the same content height (44px).
> - [ ] An action that changes public content shows how it will look in public before it is submitted.
> - [ ] A confirmed verdict is never edited in place. A revision is a new record with a reason, and the original stays visible.
> - [ ] Provider keys and other secrets are shown as references only; they are never stored in the settings table or written to logs (#42).
> - [ ] Every action writes an audit record; writes go to `apps/pipeline` through the internal call (#74).
> - [ ] Matches the boards at desktop and phone widths.
> - [ ] Correct in light and dark themes.
> - [ ] No horizontal scrollbar.
> 
> ## Depends on
> - UI-12 (#115)
> - UI-36 (#139)
> - #162 for its data: build against the read contracts and fixtures. It does not need the pipeline or the database.
> - M4-01 (#74): every action writes through its internal call.
> 
> ## Related
> Related: #75, #76, #77, #78, #80.
> 
> ## Definition of done
> - [ ] Acceptance criteria met
> - [ ] `bun run check` passes
> - [ ] Rule changes are tested
> - [ ] No invariant in `CLAUDE.md` is broken
> 
> ## Updated 2026-11-23
> Added #74 to Depends on: every action writes through its internal call.
> 
> 
> ---
> _Generated by [Claude Code](https://claude.ai/code)_

## Not passed

### 2-preview-before-public.mjs: FAIL (1)

Before, at the lock (1):
```
FAIL: public changes are not previewed before they are sent:
- Corrections: no choice of summary
- Corrections: no actions "Correct: add a note under the summary" and "Retract: stop showing the summary"
- Corrections: no field for the public note
- Verdicts: the waiting test's text is not shown
- Verdicts: no button to confirm the proposed verdict
```
Now (1):
```
FAIL: public changes are not previewed before they are sent:
- Correction: no button to send it
- Verdict: no button to send it
```

### 4-secrets-as-references.mjs: FAIL (1)

Before, at the lock (1):
```
FAIL: secrets on the desk:
- Settings: no control labelled "Scan every"
- Settings: the summary provider (name and model) is not shown
- Settings: 20 of 20 source groups have no row with a switch and a minimum interval (e.g. App Store charts, arXiv cs.AI, cs.CL, cs.LG, Bluesky key accounts)
```
Now (1):
```
FAIL: secrets on the desk:
- no "Save settings" button for "Scan every" on the Settings tab
```
![desk-tabs-settings-provider.png](desk-tabs/4-secrets-as-references.mjs/desk-tabs-settings-provider.png)

### 5-every-action-audited.mjs: FAIL (1)

Before, at the lock (1):
```
FAIL: desk actions and their audit records:
- change a setting: Settings: no control labelled "Scan every"
- change a setting: Settings: the summary provider (name and model) is not shown
- change a setting: Settings: 20 of 20 source groups have no row with a switch and a minimum interval (e.g. App Store charts, arXiv cs.AI, cs.CL, cs.LG, Bluesky key accounts)
- switch a source group off: Settings: no control labelled "Scan every"
- switch a source group off: Settings: the summary provider (name and model) is not shown
- switch a source group off: Settings: 20 of 20 source groups have no row with a switch and a minimum interval (e.g. App Store charts, arXiv cs.AI, cs.CL, cs.LG, Bluesky key accounts)
- confirm a verdict: Verdicts: the waiting test's text is not shown
- confirm a verdict: Verdicts: no button to confirm the proposed verdict
- rename a topic: Topics: no field to find a topic
- publish a correction: Corrections: no choice of summary
- publish a correction: Corrections: no actions "Correct: add a note under the summary" and "Retract: stop showing the summary"
- publish a correction: Corrections: no field for the public note
```
Now (1):
```
FAIL: desk actions and their audit records:
- change a setting: no "Save settings" button
- switch a source group off: the switch has no button that saves it
- rename a topic: the new name has no button that sends it
- publish a correction: the note has no button that publishes it
```

## Project tests: pass

`bun test`

## Passed

### 1-settings-rows-44.mjs: pass

Before, at the lock (1):
```
FAIL: settings rows of one group are not all 44px high:
- Settings: no control labelled "Scan every"
- Settings: the summary provider (name and model) is not shown
- Settings: 20 of 20 source groups have no row with a switch and a minimum interval (e.g. App Store charts, arXiv cs.AI, cs.CL, cs.LG, Bluesky key accounts)
```
Now (0):
```
PASS: on the desk's Settings tab at 1440px, 30 rows in 30 groups (scan frequency, the summary provider, every source group's switch and minimum interval) each have a 44px content height; picture: /private/tmp/claude-501/s/758068079866/scratchpad/wt-desk-tabs/evidence/desk-tabs/1-settings-rows-44.mjs/desk-tabs-settings-rows.png
```
![desk-tabs-settings-rows.png](desk-tabs/1-settings-rows-44.mjs/desk-tabs-settings-rows.png)

### 3-verdict-revision.mjs: pass

Before, at the lock (1):
```
FAIL: revising a confirmed verdict on the Verdicts tab:
- Verdicts: the waiting test's text is not shown
- Verdicts: no button to confirm the proposed verdict
```
Now (0):
```
PASS: on the Verdicts tab a confirmed verdict was revised to Miss: its row is unchanged, a new row revises it with the reason, and the desk and the topic page show both; picture: /private/tmp/claude-501/s/758068079866/scratchpad/wt-desk-tabs/evidence/desk-tabs/3-verdict-revision.mjs/desk-tabs-verdict-revised.png
```
![desk-tabs-verdict-revised.png](desk-tabs/3-verdict-revision.mjs/desk-tabs-verdict-revised.png)

### 6-matches-boards.mjs: pass

Before, at the lock (1):
```
- desktop (1440px), Settings: 20 of 20 source groups have no row with a switch and a minimum interval (e.g. App Store charts, arXiv cs.AI, cs.CL, cs.LG, Bluesky key accounts)
- desktop (1440px), Verdicts: the waiting test's text is not shown
- desktop (1440px), Verdicts: no button to confirm the proposed verdict
- desktop (1440px), Topics: no field to find a topic
- desktop (1440px), Corrections: no choice of summary
- desktop (1440px), Corrections: no actions "Correct: add a note under the summary" and "Retract: stop showing the summary"
- desktop (1440px), Corrections: no field for the public note
- desktop (1440px), Scans: the first scan's time is not shown
- desktop (1440px), Scans: the first scan is not shown "Done"
- phone (390px), Settings: no control labelled "Scan every"
- phone (390px), Settings: the summary provider (name and model) is not shown
- phone (390px), Settings: 20 of 20 source groups have no row with a switch and a minimum interval (e.g. App Store charts, arXiv cs.AI, cs.CL, cs.LG, Bluesky key accounts)
- phone (390px), Verdicts: the waiting test's text is not shown
- phone (390px), Verdicts: no button to confirm the proposed verdict
- phone (390px), Topics: no field to find a topic
- phone (390px), Corrections: no choice of summary
- phone (390px), Corrections: no actions "Correct: add a note under the summary" and "Retract: stop showing the summary"
- phone (390px), Corrections: no field for the public note
- phone (390px), Scans: the first scan's time is not shown
- phone (390px), Scans: the first scan is not shown "Done"
```
Now (0):
```
PASS: at 1440 and 390 pixels all five tabs hold board 24's content: 44px controls on screen, right-aligned settings, dark Save and Publish, the test in a dashed italic ticket stub, a labelled topic search, framed scan badges; pictures: /private/tmp/claude-501/s/758068079866/scratchpad/wt-desk-tabs/evidence/desk-tabs/6-matches-boards.mjs/desk-tabs-desktop-settings.png, /private/tmp/claude-501/s/758068079866/scratchpad/wt-desk-tabs/evidence/desk-tabs/6-matches-boards.mjs/desk-tabs-desktop-verdicts.png, /private/tmp/claude-501/s/758068079866/scratchpad/wt-desk-tabs/evidence/desk-tabs/6-matches-boards.mjs/desk-tabs-desktop-topics.png, /private/tmp/claude-501/s/758068079866/scratchpad/wt-desk-tabs/evidence/desk-tabs/6-matches-boards.mjs/desk-tabs-desktop-corrections.png, /private/tmp/claude-501/s/758068079866/scratchpad/wt-desk-tabs/evidence/desk-tabs/6-matches-boards.mjs/desk-tabs-desktop-scans.png, /private/tmp/claude-501/s/758068079866/scratchpad/wt-desk-tabs/evidence/desk-tabs/6-matches-boards.mjs/desk-tabs-phone-settings.png, /private/tmp/claude-501/s/758068079866/scratchpad/wt-desk-tabs/evidence/desk-tabs/6-matches-boards.mjs/desk-tabs-phone-verdicts.png, /private/tmp/claude-501/s/758068079866/scratchpad/wt-desk-tabs/evidence/desk-tabs/6-matches-boards.mjs/desk-tabs-phone-topics.png, /private/tmp/claude-501/s/758068079866/scratchpad/wt-desk-tabs/evidence/desk-tabs/6-matches-boards.mjs/desk-tabs-phone-corrections.png, /private/tmp/claude-501/s/758068079866/scratchpad/wt-desk-tabs/evidence/desk-tabs/6-matches-boards.mjs/desk-tabs-phone-scans.png
```
![desk-tabs-desktop-corrections.png](desk-tabs/6-matches-boards.mjs/desk-tabs-desktop-corrections.png)
![desk-tabs-desktop-scans.png](desk-tabs/6-matches-boards.mjs/desk-tabs-desktop-scans.png)
![desk-tabs-desktop-settings.png](desk-tabs/6-matches-boards.mjs/desk-tabs-desktop-settings.png)
![desk-tabs-desktop-topics.png](desk-tabs/6-matches-boards.mjs/desk-tabs-desktop-topics.png)
![desk-tabs-desktop-verdicts.png](desk-tabs/6-matches-boards.mjs/desk-tabs-desktop-verdicts.png)
![desk-tabs-phone-corrections.png](desk-tabs/6-matches-boards.mjs/desk-tabs-phone-corrections.png)
![desk-tabs-phone-scans.png](desk-tabs/6-matches-boards.mjs/desk-tabs-phone-scans.png)
![desk-tabs-phone-settings.png](desk-tabs/6-matches-boards.mjs/desk-tabs-phone-settings.png)
![desk-tabs-phone-topics.png](desk-tabs/6-matches-boards.mjs/desk-tabs-phone-topics.png)
![desk-tabs-phone-verdicts.png](desk-tabs/6-matches-boards.mjs/desk-tabs-phone-verdicts.png)

### 7-themes.mjs: pass

Before, at the lock (1):
```
- light, Settings: 20 of 20 source groups have no row with a switch and a minimum interval (e.g. App Store charts, arXiv cs.AI, cs.CL, cs.LG, Bluesky key accounts)
- light, Verdicts: the waiting test's text is not shown
- light, Verdicts: no button to confirm the proposed verdict
- light, Topics: no field to find a topic
- light, Corrections: no choice of summary
- light, Corrections: no actions "Correct: add a note under the summary" and "Retract: stop showing the summary"
- light, Corrections: no field for the public note
- light, Scans: the first scan's time is not shown
- light, Scans: the first scan is not shown "Done"
- dark, Settings: no control labelled "Scan every"
- dark, Settings: the summary provider (name and model) is not shown
- dark, Settings: 20 of 20 source groups have no row with a switch and a minimum interval (e.g. App Store charts, arXiv cs.AI, cs.CL, cs.LG, Bluesky key accounts)
- dark, Verdicts: the waiting test's text is not shown
- dark, Verdicts: no button to confirm the proposed verdict
- dark, Topics: no field to find a topic
- dark, Corrections: no choice of summary
- dark, Corrections: no actions "Correct: add a note under the summary" and "Retract: stop showing the summary"
- dark, Corrections: no field for the public note
- dark, Scans: the first scan's time is not shown
- dark, Scans: the first scan is not shown "Done"
```
Now (0):
```
PASS: in light and dark themes all five tabs hold their content, the page follows the theme, every text meets AA contrast and every field stands out 3:1; pictures: /private/tmp/claude-501/s/758068079866/scratchpad/wt-desk-tabs/evidence/desk-tabs/7-themes.mjs/desk-tabs-light-settings.png, /private/tmp/claude-501/s/758068079866/scratchpad/wt-desk-tabs/evidence/desk-tabs/7-themes.mjs/desk-tabs-light-verdicts.png, /private/tmp/claude-501/s/758068079866/scratchpad/wt-desk-tabs/evidence/desk-tabs/7-themes.mjs/desk-tabs-light-topics.png, /private/tmp/claude-501/s/758068079866/scratchpad/wt-desk-tabs/evidence/desk-tabs/7-themes.mjs/desk-tabs-light-corrections.png, /private/tmp/claude-501/s/758068079866/scratchpad/wt-desk-tabs/evidence/desk-tabs/7-themes.mjs/desk-tabs-light-scans.png, /private/tmp/claude-501/s/758068079866/scratchpad/wt-desk-tabs/evidence/desk-tabs/7-themes.mjs/desk-tabs-dark-settings.png, /private/tmp/claude-501/s/758068079866/scratchpad/wt-desk-tabs/evidence/desk-tabs/7-themes.mjs/desk-tabs-dark-verdicts.png, /private/tmp/claude-501/s/758068079866/scratchpad/wt-desk-tabs/evidence/desk-tabs/7-themes.mjs/desk-tabs-dark-topics.png, /private/tmp/claude-501/s/758068079866/scratchpad/wt-desk-tabs/evidence/desk-tabs/7-themes.mjs/desk-tabs-dark-corrections.png, /private/tmp/claude-501/s/758068079866/scratchpad/wt-desk-tabs/evidence/desk-tabs/7-themes.mjs/desk-tabs-dark-scans.png
```
![desk-tabs-dark-corrections.png](desk-tabs/7-themes.mjs/desk-tabs-dark-corrections.png)
![desk-tabs-dark-scans.png](desk-tabs/7-themes.mjs/desk-tabs-dark-scans.png)
![desk-tabs-dark-settings.png](desk-tabs/7-themes.mjs/desk-tabs-dark-settings.png)
![desk-tabs-dark-topics.png](desk-tabs/7-themes.mjs/desk-tabs-dark-topics.png)
![desk-tabs-dark-verdicts.png](desk-tabs/7-themes.mjs/desk-tabs-dark-verdicts.png)
![desk-tabs-light-corrections.png](desk-tabs/7-themes.mjs/desk-tabs-light-corrections.png)
![desk-tabs-light-scans.png](desk-tabs/7-themes.mjs/desk-tabs-light-scans.png)
![desk-tabs-light-settings.png](desk-tabs/7-themes.mjs/desk-tabs-light-settings.png)
![desk-tabs-light-topics.png](desk-tabs/7-themes.mjs/desk-tabs-light-topics.png)
![desk-tabs-light-verdicts.png](desk-tabs/7-themes.mjs/desk-tabs-light-verdicts.png)

### 8-no-horizontal-scroll.mjs: pass

Before, at the lock (1):
```
FAIL: the desk's tabs scroll sideways:
- 320px, Settings: no control labelled "Scan every"
- 320px, Settings: the summary provider (name and model) is not shown
- 320px, Settings: 20 of 20 source groups have no row with a switch and a minimum interval (e.g. App Store charts, arXiv cs.AI, cs.CL, cs.LG, Bluesky key accounts)
```
Now (0):
```
PASS: the desk's five tabs, with their content, in en, zh and ja, at 320, 390, 768, 1024 and 1440 pixels, never scroll sideways, the page or anything in it
```
