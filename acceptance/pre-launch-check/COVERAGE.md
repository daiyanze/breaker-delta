# Coverage of pre-launch-check

The checks drive local mode over the `busy` fixtures (site.ts): 15 public pages in en, zh and ja, the desk's five tabs and two pages in en, zh and ja, and four mail pages in English.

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
