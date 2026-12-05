# Evidence: skip-link

**pass** · 5 of 5 checks pass · head 44268ff3 · plan 121c344 · lock 3f9a4139fe84
2026-12-05T13:18:39.293Z · onus 0.10.0 · node v26.7.0 · runtime unknown · model unknown

## No check proves these

- not covered: No page has a "skip to content" link. Found by the M3-17 accessibility and performance pass (#72). (Background; every check fails on today's pages because of it.)
- not covered: On the front page (`busy` fixtures, 1280 px), Tab from the top reaches the language menu, the theme switch, search, the wordmark and the sections menu before the first story. Every page has one `<main>` and named `<nav>` landmarks, so WCAG 2.2 AA 2.4.1 (Bypass Blocks) is met for screen-reader users. A sighted keyboard user still tabs through the masthead on every page. (What was measured, not something to build. The checks require exactly one `<main>` per page; named `<nav>` landmarks and screen readers are not tested.)
- not covered: It goes into `Document` (`packages/ui/src/runtime`) or the masthead, so every page gets it, with an id on each page's `<main>` and the label in every enabled language. (Where the code lives is not checked; what a reader sees is: checks 1 to 3 prove every page the local site serves has it, links to its `<main>` by id, and has a label in en, zh and ja.)
- not verified: The first Tab on every page focuses the skip link, and it is visible then. ("Every page" is every page the local site serves over the fixtures: each route in each language, a not-found page, the other fixture sets' front pages and the placeholder. The confirm and subscription landing pages have no route yet (#81) and the page that did not load (500) cannot be reached with fixtures, so they are not opened. Headless Chromium only.)
- not verified: Without focus, no screenshot changes. (Check 4 compares full-page screenshots of the pages above, in this checkout and where it left develop, with fonts loaded and animation off. It does not run `bun run ui:screens`, whose catalog states include forced focus, which the skip link is allowed to change.)
- not verified: Owner's decision on the look (2026-12-05): hidden until focused; when Tab focuses it, a small paper-coloured label with ink text floats at the top-left of the page, using the site's existing focus ring. It does not push the layout, so screenshots do not change. (Check 5 measures it: within 48 px of the top-left, at most 64 px tall and half the window wide, background and text colour equal to the page's paper and ink, the same outline as the next focused link, no other element moving. Whether it looks right is judged by sight from check 1's pictures in $ONUS_PICTURES.)
- not covered: How it looks while focused is a design choice that Tide Paper does not cover yet. That is why this is ticketed and not done in #72. (Context; the owner's decision below it is checked.)

## Request

> Work issue #377 [M3-17b] Add a skip link to the main content.
> 
> ## Summary
> No page has a "skip to content" link. Found by the M3-17 accessibility and performance pass (#72).
> 
> ## Measured
> On the front page (`busy` fixtures, 1280 px), Tab from the top reaches the language menu, the theme switch, search, the wordmark and the sections menu before the first story. Every page has one `<main>` and named `<nav>` landmarks, so WCAG 2.2 AA 2.4.1 (Bypass Blocks) is met for screen-reader users. A sighted keyboard user still tabs through the masthead on every page.
> 
> ## What to build
> A first focusable link, "Skip to the stories" or similar, hidden until it has focus, that moves focus to `<main>`. It goes into `Document` (`packages/ui/src/runtime`) or the masthead, so every page gets it, with an id on each page's `<main>` and the label in every enabled language.
> 
> How it looks while focused is a design choice that Tide Paper does not cover yet. That is why this is ticketed and not done in #72.
> 
> ## Acceptance criteria
> - [ ] The first Tab on every page focuses the skip link, and it is visible then.
> - [ ] Following it puts focus at the start of `<main>`.
> - [ ] Its label exists in every enabled language.
> - [ ] Without focus, no screenshot changes.
> 
> Owner's decision on the look (2026-12-05): hidden until focused; when Tab focuses it, a small paper-coloured label with ink text floats at the top-left of the page, using the site's existing focus ring. It does not push the layout, so screenshots do not change.

## Project tests: pass

`bun test`

## Passed

### 1-first-tab.mjs: pass

Before, at the lock (1):
```
FAIL: 135 of 135 page loads fail:
  / (1280 px, light): the first Tab focuses <summary class="LanguageMenu-button"> "English", not a link to <main> (main has no id) (1 <main>)
  / (1280 px, dark): the first Tab focuses <summary class="LanguageMenu-button"> "English", not a link to <main> (main has no id) (1 <main>)
  / (390 px, light): the first Tab focuses <summary class="LanguageMenu-button"> "", not a link to <main> (main has no id) (1 <main>)
  /edition/20261119T0500 (1280 px, light): the first Tab focuses <summary class="LanguageMenu-button"> "English", not a link to <main> (main has no id) (1 <main>)
  /edition/20261119T0500 (1280 px, dark): the first Tab focuses <summary class="LanguageMenu-button"> "English", not a link to <main> (main has no id) (1 <main>)
  /edition/20261119T0500 (390 px, light): the first Tab focuses <summary class="LanguageMenu-button"> "", not a link to <main> (main has no id) (1 <main>)
  /topic/chipmaker-board-founder-ceo (1280 px, light): the first Tab focuses <summary class="LanguageMenu-button"> "English", not a link to <main> (main has no id) (1 <main>)
  /topic/chipmaker-board-founder-ceo (1280 px, dark): the first Tab focuses <summary class="LanguageMenu-button"> "English", not a link to <main> (main has no id) (1 <main>)
  /topic/chipmaker-board-founder-ceo (390 px, light): the first Tab focuses <summary class="LanguageMenu-button"> "", not a link to <main> (main has no id) (1 <main>)
  /record (1280 px, light): the first Tab focuses <summary class="LanguageMenu-button"> "English", not a link to <main> (main has no id) (1 <main>)
  /record (1280 px, dark): the first Tab focuses <summary class="LanguageMenu-button"> "English", not a link to <main> (main has no id) (1 <main>)
  /record (390 px, light): the first Tab focuses <summary class="LanguageMenu-button"> "", not a link to <main> (main has no id) (1 <main>)
  ...
```
Now (0):
```
PASS: on 45 pages (en, ja, zh; 135 loads at 1280 px light and dark and 390 px) the first Tab focuses a visible link to the page's <main>
```
![skip-link-focused-en-1280-dark.png](skip-link/1-first-tab.mjs/skip-link-focused-en-1280-dark.png)
![skip-link-focused-en-1280-light.png](skip-link/1-first-tab.mjs/skip-link-focused-en-1280-light.png)
![skip-link-focused-en-390-light.png](skip-link/1-first-tab.mjs/skip-link-focused-en-390-light.png)
![skip-link-focused-front-1280-full-window.png](skip-link/1-first-tab.mjs/skip-link-focused-front-1280-full-window.png)
![skip-link-focused-front-390-full-window.png](skip-link/1-first-tab.mjs/skip-link-focused-front-390-full-window.png)
![skip-link-focused-ja-1280-dark.png](skip-link/1-first-tab.mjs/skip-link-focused-ja-1280-dark.png)
![skip-link-focused-ja-1280-light.png](skip-link/1-first-tab.mjs/skip-link-focused-ja-1280-light.png)
![skip-link-focused-ja-390-light.png](skip-link/1-first-tab.mjs/skip-link-focused-ja-390-light.png)
![skip-link-focused-zh-1280-dark.png](skip-link/1-first-tab.mjs/skip-link-focused-zh-1280-dark.png)
![skip-link-focused-zh-1280-light.png](skip-link/1-first-tab.mjs/skip-link-focused-zh-1280-light.png)
![skip-link-focused-zh-390-light.png](skip-link/1-first-tab.mjs/skip-link-focused-zh-390-light.png)

### 2-follow-to-main.mjs: pass

Before, at the lock (1):
```
FAIL: 45 of 45 pages fail:
  /: the first Tab focuses <summary class="LanguageMenu-button"> "English", not a skip link to <main>
  /edition/20261119T0500: the first Tab focuses <summary class="LanguageMenu-button"> "English", not a skip link to <main>
  /topic/chipmaker-board-founder-ceo: the first Tab focuses <summary class="LanguageMenu-button"> "English", not a skip link to <main>
  /record: the first Tab focuses <summary class="LanguageMenu-button"> "English", not a skip link to <main>
  /search: the first Tab focuses <summary class="LanguageMenu-button"> "English", not a skip link to <main>
  /search?q=a: the first Tab focuses <summary class="LanguageMenu-button"> "English", not a skip link to <main>
  /sources: the first Tab focuses <summary class="LanguageMenu-button"> "English", not a skip link to <main>
  /sources/official_blogs: the first Tab focuses <summary class="LanguageMenu-button"> "English", not a skip link to <main>
  /echoes: the first Tab focuses <summary class="LanguageMenu-button"> "English", not a skip link to <main>
  /changes: the first Tab focuses <summary class="LanguageMenu-button"> "English", not a skip link to <main>
  /about: the first Tab focuses <summary class="LanguageMenu-button"> "English", not a skip link to <main>
  /privacy: the first Tab focuses <summary class="LanguageMenu-button"> "English", not a skip link to <main>
  ...
```
Now (0):
```
PASS: on 45 pages (en, ja, zh, 1280 px) Tab then Enter on the skip link puts focus at the start of <main>, and the next Tab reaches main's first control
```

### 3-label-languages.mjs: pass

Before, at the lock (1):
```
FAIL: 42 problems:
  /: the first Tab focuses <summary class="LanguageMenu-button"> "English", not a skip link to <main>
  /edition/20261119T0500: the first Tab focuses <summary class="LanguageMenu-button"> "English", not a skip link to <main>
  /topic/chipmaker-board-founder-ceo: the first Tab focuses <summary class="LanguageMenu-button"> "English", not a skip link to <main>
  /record: the first Tab focuses <summary class="LanguageMenu-button"> "English", not a skip link to <main>
  /search: the first Tab focuses <summary class="LanguageMenu-button"> "English", not a skip link to <main>
  /search?q=a: the first Tab focuses <summary class="LanguageMenu-button"> "English", not a skip link to <main>
  /sources: the first Tab focuses <summary class="LanguageMenu-button"> "English", not a skip link to <main>
  /sources/official_blogs: the first Tab focuses <summary class="LanguageMenu-button"> "English", not a skip link to <main>
  /echoes: the first Tab focuses <summary class="LanguageMenu-button"> "English", not a skip link to <main>
  /changes: the first Tab focuses <summary class="LanguageMenu-button"> "English", not a skip link to <main>
  /about: the first Tab focuses <summary class="LanguageMenu-button"> "English", not a skip link to <main>
  /privacy: the first Tab focuses <summary class="LanguageMenu-button"> "English", not a skip link to <main>
  ...
```
Now (0):
```
PASS: the skip link's label is shown in each enabled language on all 42 pages: en "Skip to content", ja "本文へスキップ", zh "跳到正文"
```

### 4-no-change-without-focus.mjs: pass

Before, at the lock (timeout):
```
(no output)
```
Now (0):
```
PASS: 135 full-page screenshots of 45 pages (en, ja, zh; 1280 px light and dark, 390 px) with nothing focused equal develop's (cb16a60f) byte for byte, also after focus leaves the skip link
```

### 5-focused-look.mjs: pass

Before, at the lock (1):
```
FAIL: 135 page loads fail:
  / (1280 px, light): the first Tab focuses <summary class="LanguageMenu-button"> "English", not a skip link to <main>
  / (1280 px, dark): the first Tab focuses <summary class="LanguageMenu-button"> "English", not a skip link to <main>
  / (390 px, light): the first Tab focuses <summary class="LanguageMenu-button"> "", not a skip link to <main>
  /edition/20261119T0500 (1280 px, light): the first Tab focuses <summary class="LanguageMenu-button"> "English", not a skip link to <main>
  /edition/20261119T0500 (1280 px, dark): the first Tab focuses <summary class="LanguageMenu-button"> "English", not a skip link to <main>
  /edition/20261119T0500 (390 px, light): the first Tab focuses <summary class="LanguageMenu-button"> "", not a skip link to <main>
  /topic/chipmaker-board-founder-ceo (1280 px, light): the first Tab focuses <summary class="LanguageMenu-button"> "English", not a skip link to <main>
  /topic/chipmaker-board-founder-ceo (1280 px, dark): the first Tab focuses <summary class="LanguageMenu-button"> "English", not a skip link to <main>
  /topic/chipmaker-board-founder-ceo (390 px, light): the first Tab focuses <summary class="LanguageMenu-button"> "", not a skip link to <main>
  /record (1280 px, light): the first Tab focuses <summary class="LanguageMenu-button"> "English", not a skip link to <main>
  /record (1280 px, dark): the first Tab focuses <summary class="LanguageMenu-button"> "English", not a skip link to <main>
  /record (390 px, light): the first Tab focuses <summary class="LanguageMenu-button"> "", not a skip link to <main>
  ...
```
Now (0):
```
PASS: on 45 pages (en, ja, zh; 135 loads at 1280 px light and dark and 390 px) the focused skip link is a small paper label with ink text at the top-left, in the site's focus ring, and nothing else moves
```
