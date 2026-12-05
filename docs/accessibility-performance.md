# Accessibility and performance check (M3-17)

The pass of issue #72 over the site as it stood on 2026-12-05 (`develop` at
`a261fd65`): keyboard use, contrast, mobile and load speed. M3-11 (#66) and
the M3-12 metadata (#71) are deferred to the owner's review, so the front
page and its About copy are checked as they are now, not as those issues
will leave them. Run it again when a page or a component changes much.

## How it was checked

All on the local site over the fixtures, in headless Chromium (the browser
`bun run ui:browser` installs), with no network:

- `acceptance/m3-17-a11y-perf/audit.ts` (run by
  `node acceptance/m3-17-a11y-perf/1-check-note.mjs`): every route (front
  page, a topic, track record, search with and without a query, sources, a
  source group, echoes, changes, an unknown path) in English, Chinese and
  Japanese over `busy`, and in English over `fresh` and `quiet`: 48 pages,
  43 of them HTML.
- A few probes by hand, with Playwright on the same site: landmarks,
  headings, names, target size, tab order, and what each page downloads.

## Findings

| Area | What was checked | Result |
| --- | --- | --- |
| Keyboard | Tab from the top reaches every visible focusable element, and each looks different while it has keyboard focus (pictures with and without focus compared), 1280 px: 298 elements, each pictured in light and dark | Pass |
| Keyboard | Tab order on the front page: language menu, theme switch, search, wordmark, sections, then the stories (checked by hand; no committed test) | Pass. No skip link: ticketed as #377 (keyboard). Bypass Blocks (2.4.1) is met by the landmarks below |
| Keyboard | Names: every link, button and form field has one; no image without `alt`; no duplicate `id` | Pass |
| Contrast | Every visible text against what is behind it, WCAG 2.2 AA (4.5:1, 3:1 for large text), light and dark, 1280 and 320 px: 12,213 texts | Pass |
| Mobile | A device-width viewport that allows zoom; no page wider than a 320 or 375 px screen | Pass |
| Mobile | Targets under 24 by 24 px (2.5.8): the language links and one footer link on the topic page are smaller, with enough space around them for the spacing exception (checked by hand; no committed test) | Pass |
| Mobile | The stylesheet has `prefers-reduced-motion` rules (present; what each one stops was not checked) | Pass |
| Structure | `lang` on `<html>` matches the page language; one `<main>`; one `<h1>`; `<nav>` landmarks named in the page language, one "Main" shown at each width | Pass |
| Load | English front page, empty cache: about 250 KiB (13 KiB HTML, 41 KiB CSS, 179 KiB fonts, 15 KiB JS, at gzip size where text) | Pass |
| Load | Chinese and Japanese pages, empty cache: 5 of the 18 weigh 1674 to 2082 KiB (`/zh/`, `/zh/changes`, `/zh/topic/<slug>`, `/ja/`, `/ja/topic/<slug>`), almost all Noto font slices (36 on `/zh/`); the other 13 weigh 787 to 1593 KiB | Those 5 are over the 1600 KiB budget the audit uses: ticketed as #376 (load), since every fix changes the type of every Chinese and Japanese page |
| Load | The unknown path answers a plain-text 404 with no page around it | Not judged here; the 404 page is #138 |

## Not checked

- Screen readers (VoiceOver, NVDA) and the order they read a page in.
- Real phones, and touch.
- Timing on the hosted Worker: Core Web Vitals, compression and cache
  headers. The local server does not compress, so text was counted at its
  gzip size.
- The desk, emails and share cards: not built, or not pages a reader
  browses.

## Budget

1600 KiB per page on an empty cache is the audit's number, not a setting.
If the site takes a page-weight budget, it belongs in the settings table
(invariant 9); #376 asks the owner for that choice.
