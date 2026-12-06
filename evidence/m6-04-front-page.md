# Evidence: m6-04-front-page

**pass** · 3 of 3 checks pass · head cbf65f1c · plan c96e6fd · lock a2fbed763d30
2026-12-06T04:39:53.088Z · onus 0.10.0 · node v26.7.0 · runtime unknown · model unknown

## No check proves these

- not verified: A visitor knows how to run it without reading code. (No check proves the criterion as a whole. Checks 1 to 3 cover the parts of the front page that are missing: screenshots, licence and contributing notes. The run instructions are already there and already work: a check that followed the README Quickstart on the branch a plain `git clone` gets (`develop`, GitHub's default branch), ran its commands offline in a temporary folder and opened the address it names passed before any work was done, so it was dropped, because a check must fail first. Whether a person understands the text is not checked.)
- not verified: README screenshots. (Check 1 proves the README shows a page-sized picture from the repository with alt text. Whether the picture shows the current site is judged by sight from the copies in $ONUS_PICTURES.)
- not covered: Quickstart. (Already in the README and already runs, so no check of it can fail before the work; see the first line.)
- not verified: licence. (Check 2 reads the root licence file for the full Apache License 2.0 terms. That GitHub detects it and shows the licence on the repository page needs the network and is not seen.)
- not verified: contributing notes. (Check 3 proves a CONTRIBUTING file where GitHub shows it, linked from the README, whose commands, branch and links are true of this repository. Whether the notes are enough for a contributor is judged by a person.)
- not covered: Depends on M5-05. (Ordering of work.)
- not covered: `bun run check` passes; Rule changes are tested; No invariant in `CLAUDE.md` is broken. (Definition of done, checked by CI and review.)

## Request

> [M6-04] Repository front page
> 
> ## Summary
> README screenshots, Quickstart, licence, contributing notes.
> 
> ## Acceptance criteria
> - [ ] A visitor knows how to run it without reading code.
> 
> ## Depends on
> M5-05
> 
> ## Definition of done
> - [ ] Acceptance criteria met
> - [ ] `bun run check` passes
> - [ ] Rule changes are tested
> - [ ] No invariant in `CLAUDE.md` is broken

## Project tests: pass

`bun test`

## Passed

### 1-readme-screenshots.mjs: pass

Before, at the lock (1):
```
FAIL: the README shows no picture at all
```
Now (0):
```
PASS: the README shows 2 screenshot(s) from the repository (docs/images/front-page.png PNG 1280x860, docs/images/topic-page.png PNG 1280x860), copied to /Users/daiyanze/Documents/work/bd-m6-04/evidence/m6-04-front-page/1-readme-screenshots.mjs to judge by sight
```
![readme-1-front-page.png](m6-04-front-page/1-readme-screenshots.mjs/readme-1-front-page.png)
![readme-2-topic-page.png](m6-04-front-page/1-readme-screenshots.mjs/readme-2-topic-page.png)

### 2-licence-file.mjs: pass

Before, at the lock (1):
```
FAIL: no licence file at the repository root (looked for LICENSE, LICENSE.md, LICENSE.txt, LICENCE, LICENCE.md, COPYING)
```
Now (0):
```
PASS: LICENSE holds the full Apache License 2.0 (all nine sections) and the README's licence section links to it
```

### 3-contributing-notes.mjs: pass

Before, at the lock (1):
```
FAIL: no contributing notes where GitHub looks (CONTRIBUTING.md, docs/CONTRIBUTING.md, .github/CONTRIBUTING.md, CONTRIBUTING)
```
Now (0):
```
PASS: CONTRIBUTING.md is linked from the README, names 5 real script(s) including `bun run check`, the `develop` branch and AGENTS.md, and every relative link in it opens
```
