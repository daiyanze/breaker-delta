# Evidence: first-run

**pass** · 11 of 11 checks pass · head 7575d937 · plan 144ec4c · lock 3b9e355989bd
2026-12-06T01:06:20.558Z · onus 0.10.0 · node v26.7.0 · runtime unknown · model unknown

## No check proves these

- not verified: Four steps: who may open the desk; who writes the summaries (choose a provider, enter a key, test); which sources to read (8 preset groups, each can be turned off, more can be added); run the first scan. The checks go through all four steps, and check 7 counts four; no check turns a group off or adds a source inside step 3 (check 4 turns one off later in Settings), and none counts 8 preset groups (the checks run on fixture sources).
- not verified: Each step has three looks: done, in progress, not started. Checks 5 and 7 tell the looks apart by their approved words ("Done", "Step n of 4", "Not yet"); how each look is drawn is for a person, from the pictures of checks 9 and 10.
- not verified: When the key test fails, setup stays on that step and says why. Check 1 makes the test fail only one way, a provider that does not answer (outbound connections are refused, so no network is used); a wrong key and no credit are not seen, and the reason is any new sentence, not checked for its meaning.
- not verified: All four choices can be changed later in Settings. Check 4 changes the source groups and the scan interval and reads them back; for who can open the desk and who writes the summaries it only sees that Settings shows the method in use and offers a way to change the provider. The scan interval stands in for the fourth step, which has no choice of its own.
- not verified: A provider key is never stored in the settings table or written to logs (#42). Check 6 covers local mode only, and the logs are the launcher's output; the Workers' logs on Cloudflare are not seen.
- not verified: Locally the key goes to the local config file. Check 6 sees it only when the setup accepts the key; with outbound connections refused, a key test that really calls the provider cannot pass, and then only the absence from settings and logs is seen.
- not covered: On Cloudflare the step names the secret to set and tests it.
- not verified: Strings exist in three languages; use the approved text in `design/strings/desk-setup.json`. Check 8 sees the 21 texts of step 2 in progress; "bar", "lang", "ok" (a key that works) and "test" are not seen.
- not verified: Matches the boards at desktop and phone widths. Check 9 measures what can be measured (steps in order, the cat beside its line, 44px controls, the dark button); the rest of the likeness is for a person, from its pictures.
- not verified: Components: `design/system/components/Mascot/`. Check 9 only sees a labelled picture beside the cat's line.
- not verified: Correct in light and dark themes. Check 10 measures the theme, text contrast and the key field's contrast; the rest is for a person, from its pictures.
- not covered: Take colour, type size and spacing from the design system's tokens; do not hard-code values.
- not covered: The boards were never rendered and checked.
- not covered: Where a board and the design system's written description disagree, follow the design system and note it here.
- not covered: Data on the boards is sample data.
- not covered: Read `design/README.md` first.
- not covered: Live copies, owner only: canvas, design system.
- not covered: #162 for its data: build against the read contracts and fixtures.
- not covered: It does not need the pipeline or the database.
- not covered: Related: #90. #90 has been updated to these four steps.
- not covered: Depends on UI-34 (#137), UI-37 (#140), UI-49 (#152).
- not covered: `bun run check` passes.
- not covered: Rule changes are tested.
- not covered: No invariant in `CLAUDE.md` is broken.

## Request

> # [UI-50] First-run setup (#153)
> 
> ## Summary
> The first time the desk is opened after an install.
> 
> ## What to build
> Four steps: who may open the desk; who writes the summaries (choose a provider, enter a key, test); which sources to read (8 preset groups, each can be turned off, more can be added); run the first scan. Each step has three looks: done, in progress, not started.
> 
> ## Design
> - Boards: 46, 24. Files in [`design/boards/`](https://github.com/daiyanze/breaker-delta/tree/develop/design/boards): `DeskSetup2.dc.html`, `Admin2.dc.html`. The index is in [`design/README.md`](https://github.com/daiyanze/breaker-delta/tree/develop/design/README.md).
> - Components: `design/system/components/Mascot/`.
> - Live copies, owner only: [canvas](https://claude.ai/artifact/JgaVWBaLnLKMfiibiMgrgB), [design system](https://claude.ai/artifact/JQu8jRY2BDFFYU5F1zLfXf).
> - Take colour, type size and spacing from the design system's tokens; do not hard-code values.
> - The boards were never rendered and checked. Where a board and the design system's written description disagree, follow the design system and note it here. Data on the boards is sample data. Read `design/README.md` first.
> 
> ## Acceptance criteria
> - [ ] When the key test fails, setup stays on that step and says why.
> - [ ] Summaries can be skipped, showing titles only.
> - [ ] Until the first scan ends the front page shows the empty state (board 17).
> - [ ] All four choices can be changed later in Settings.
> - [ ] Closing the page midway and reopening returns to the unfinished step.
> - [ ] A provider key is never stored in the settings table or written to logs (#42). Locally the key goes to the local config file; on Cloudflare the step names the secret to set and tests it.
> - [ ] Output languages keep the default (English, Chinese, Japanese) and are changed in Settings; setup has no language step.
> - [ ] Strings exist in three languages; use the approved text in `design/strings/desk-setup.json`.
> - [ ] Matches the boards at desktop and phone widths.
> - [ ] Correct in light and dark themes.
> - [ ] No horizontal scrollbar.
> 
> ## Depends on
> - UI-34 (#137)
> - UI-37 (#140)
> - UI-49 (#152)
> - #162 for its data: build against the read contracts and fixtures. It does not need the pipeline or the database.
> 
> ## Related
> Related: #90. #90 has been updated to these four steps.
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

### 1-key-test-fails.mjs: pass

Before, at the lock (1):
```
FAIL: a failed key test:
- the desk at http://127.0.0.1:54855/admin shows no first-run setup: no title "Set up your own Breaker Delta"; no step named "Which sources to read", "Run the first scan"
```
Now (0):
```
PASS: with a hosted provider that cannot be reached and a made-up key, setup stays on step 2 ("Step 2 of 4", also after reopening), never says the key works, and says why: "Anthropic OpenAI       The provider did not answer. Try again in a moment."; picture: /private/tmp/claude-501/s/758068079866/scratchpad/wt-setup/evidence/first-run/1-key-test-fails.mjs/first-run-key-test-failed.png
```
![first-run-key-test-failed.png](first-run/1-key-test-fails.mjs/first-run-key-test-failed.png)

### 10-themes.mjs: pass

Before, at the lock (1):
```
FAIL: the setup's themes:
- light, desktop: the desk at http://127.0.0.1:54871/admin shows no first-run setup: no title "Set up your own Breaker Delta"; no step named "Which sources to read", "Run the first scan"
```
Now (0):
```
PASS: in light and dark, at 1440 and 390 pixels, the setup follows the theme, every text has at least 4.5:1 contrast (3:1 when large) and the key's field stands out at 3:1; pictures: /private/tmp/claude-501/s/758068079866/scratchpad/wt-setup/evidence/first-run/10-themes.mjs/first-run-theme-light-desktop.png, /private/tmp/claude-501/s/758068079866/scratchpad/wt-setup/evidence/first-run/10-themes.mjs/first-run-theme-light-phone.png, /private/tmp/claude-501/s/758068079866/scratchpad/wt-setup/evidence/first-run/10-themes.mjs/first-run-theme-dark-desktop.png, /private/tmp/claude-501/s/758068079866/scratchpad/wt-setup/evidence/first-run/10-themes.mjs/first-run-theme-dark-phone.png
```
![first-run-theme-dark-desktop.png](first-run/10-themes.mjs/first-run-theme-dark-desktop.png)
![first-run-theme-dark-phone.png](first-run/10-themes.mjs/first-run-theme-dark-phone.png)
![first-run-theme-light-desktop.png](first-run/10-themes.mjs/first-run-theme-light-desktop.png)
![first-run-theme-light-phone.png](first-run/10-themes.mjs/first-run-theme-light-phone.png)

### 11-no-horizontal-scroll.mjs: pass

Before, at the lock (1):
```
FAIL: the setup scrolls sideways:
- the desk at http://127.0.0.1:54881/admin shows no first-run setup: no title "Set up your own Breaker Delta"; no step named "Which sources to read", "Run the first scan"
```
Now (0):
```
PASS: the setup at step 2 (key field shown) and step 3, in en, zh and ja, at 320, 390, 768, 1024 and 1440 pixels (30 views), never scrolls sideways, the page or anything in it
```

### 2-skip-summaries.mjs: pass

Before, at the lock (1):
```
FAIL: skipping summaries:
- the desk at http://127.0.0.1:54923/admin shows no first-run setup: no title "Set up your own Breaker Delta"; no step named "Which sources to read", "Run the first scan"
```
Now (0):
```
PASS: with "None: no summaries, headlines only" picked in setup, step 2 went on without a key, the first scan put 1 waves on the front page by title, their topic pages show their titles, and no summary was written; picture: /private/tmp/claude-501/s/758068079866/scratchpad/wt-setup/evidence/first-run/2-skip-summaries.mjs/first-run-front-titles-only.png
```
![first-run-front-titles-only.png](first-run/2-skip-summaries.mjs/first-run-front-titles-only.png)

### 3-empty-until-first-scan.mjs: pass

Before, at the lock (1):
```
FAIL: the front page before the first scan:
- the desk at http://127.0.0.1:54934/admin shows no first-run setup: no title "Set up your own Breaker Delta"; no step named "Which sources to read", "Run the first scan"
```
Now (0):
```
PASS: 10 front pages fetched before the first scan ended (3 with step 4 still to do) all show the empty state "No waves yet." with no topic; after the scan run from setup step 4 the front page shows waves; picture: /private/tmp/claude-501/s/758068079866/scratchpad/wt-setup/evidence/first-run/3-empty-until-first-scan.mjs/first-run-front-before-first-scan.png
```
![first-run-front-before-first-scan.png](first-run/3-empty-until-first-scan.mjs/first-run-front-before-first-scan.png)

### 4-change-in-settings.mjs: pass

Before, at the lock (1):
```
FAIL: changing the setup's choices in Settings:
- the desk at http://127.0.0.1:54944/admin shows no first-run setup: no title "Set up your own Breaker Delta"; no step named "Which sources to read", "Run the first scan"
```
Now (0):
```
PASS: after the setup, Settings shows "Who can open the desk" with the method in use, offers a way to change "Who writes the summaries", switched a source group off and changed "Scan every", both read back from the database; picture: /private/tmp/claude-501/s/758068079866/scratchpad/wt-setup/evidence/first-run/4-change-in-settings.mjs/first-run-settings-after-setup.png
```
![first-run-settings-after-setup.png](first-run/4-change-in-settings.mjs/first-run-settings-after-setup.png)

### 5-resume-unfinished-step.mjs: pass

Before, at the lock (1):
```
FAIL: reopening the setup midway:
- the desk at http://127.0.0.1:54953/admin shows no first-run setup: no title "Set up your own Breaker Delta"; no step named "Which sources to read", "Run the first scan"
```
Now (0):
```
PASS: closed after step 2 and reopened in a new browser, the desk returns to the setup with steps 1 and 2 done and step 3 in progress ("Step 3 of 4"), step 4 "Not yet"; picture: /private/tmp/claude-501/s/758068079866/scratchpad/wt-setup/evidence/first-run/5-resume-unfinished-step.mjs/first-run-reopened-midway.png
```
![first-run-reopened-midway.png](first-run/5-resume-unfinished-step.mjs/first-run-reopened-midway.png)

### 6-key-not-stored.mjs: pass

Before, at the lock (1):
```
FAIL: the provider key:
- the desk at http://127.0.0.1:54964/admin shows no first-run setup: no title "Set up your own Breaker Delta"; no step named "Which sources to read", "Run the first scan"
```
Now (0):
```
PASS: a made-up provider key typed into setup step 2 is in no settings or settings history row and in none of the launcher's logs; the key test could not reach the provider, so the step did not accept the key (files holding it: none)
```

### 7-languages-default.mjs: pass

Before, at the lock (1):
```
FAIL: the output languages:
- the desk at http://127.0.0.1:54977/admin shows no first-run setup: no title "Set up your own Breaker Delta"; no step named "Which sources to read", "Run the first scan"
```
Now (0):
```
PASS: the setup has four steps and no language choice; after it the languages are en, zh, ja; switching 日本語 off under "Site languages" in Settings stored en, zh
```

### 8-strings-three-languages.mjs: pass

Before, at the lock (1):
```
FAIL: the setup's strings:
- the desk at http://127.0.0.1:54987/admin shows no first-run setup: no title "Set up your own Breaker Delta"; no step named "Which sources to read", "Run the first scan"
```
Now (0):
```
PASS: in en, zh and ja the setup at step 2 shows all 21 approved texts of that state word for word from desk-setup.json, with no English left in zh or ja; pictures: /private/tmp/claude-501/s/758068079866/scratchpad/wt-setup/evidence/first-run/8-strings-three-languages.mjs/first-run-strings-en.png, /private/tmp/claude-501/s/758068079866/scratchpad/wt-setup/evidence/first-run/8-strings-three-languages.mjs/first-run-strings-zh.png, /private/tmp/claude-501/s/758068079866/scratchpad/wt-setup/evidence/first-run/8-strings-three-languages.mjs/first-run-strings-ja.png
```
![first-run-strings-en.png](first-run/8-strings-three-languages.mjs/first-run-strings-en.png)
![first-run-strings-ja.png](first-run/8-strings-three-languages.mjs/first-run-strings-ja.png)
![first-run-strings-zh.png](first-run/8-strings-three-languages.mjs/first-run-strings-zh.png)

### 9-matches-boards.mjs: pass

Before, at the lock (1):
```
FAIL: the setup against board 46:
- desktop (1440px): the desk at http://127.0.0.1:54996/admin shows no first-run setup: no title "Set up your own Breaker Delta"; no step named "Which sources to read", "Run the first scan"
```
Now (0):
```
PASS: at 1440 and 390 pixels the setup shows its four steps in order on screen, the cat drawn beside its line (left of the steps, then above them), every control at least 44px high and on screen, "Save and continue" filled dark; pictures: /private/tmp/claude-501/s/758068079866/scratchpad/wt-setup/evidence/first-run/9-matches-boards.mjs/first-run-board-desktop.png, /private/tmp/claude-501/s/758068079866/scratchpad/wt-setup/evidence/first-run/9-matches-boards.mjs/first-run-board-phone.png
```
![first-run-board-desktop.png](first-run/9-matches-boards.mjs/first-run-board-desktop.png)
![first-run-board-phone.png](first-run/9-matches-boards.mjs/first-run-board-phone.png)
