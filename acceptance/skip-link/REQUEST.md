Work issue #377 [M3-17b] Add a skip link to the main content.

## Summary
No page has a "skip to content" link. Found by the M3-17 accessibility and performance pass (#72).

## Measured
On the front page (`busy` fixtures, 1280 px), Tab from the top reaches the language menu, the theme switch, search, the wordmark and the sections menu before the first story. Every page has one `<main>` and named `<nav>` landmarks, so WCAG 2.2 AA 2.4.1 (Bypass Blocks) is met for screen-reader users. A sighted keyboard user still tabs through the masthead on every page.

## What to build
A first focusable link, "Skip to the stories" or similar, hidden until it has focus, that moves focus to `<main>`. It goes into `Document` (`packages/ui/src/runtime`) or the masthead, so every page gets it, with an id on each page's `<main>` and the label in every enabled language.

How it looks while focused is a design choice that Tide Paper does not cover yet. That is why this is ticketed and not done in #72.

## Acceptance criteria
- [ ] The first Tab on every page focuses the skip link, and it is visible then.
- [ ] Following it puts focus at the start of `<main>`.
- [ ] Its label exists in every enabled language.
- [ ] Without focus, no screenshot changes.

Owner's decision on the look (2026-12-05): hidden until focused; when Tab focuses it, a small paper-coloured label with ink text floats at the top-left of the page, using the site's existing focus ring. It does not push the layout, so screenshots do not change.
