# CopyLink

## Purpose

The Copy link button of the topic page's header (#125): copies the page's
address, then reads "Copied". An island for the click:
`/client/CopyLink.island.js`. Built on `Button` (`secondary`).

- It copies `path` completed with the address the page is open at, so the
  host is the one the reader sees, and a query or a fragment is left out.
- When the browser refuses, it reads the `failed` text and another click
  tries again. It never reads "Copied" unless the copy succeeded.
- It is as wide as the widest of its three texts, so it keeps its width
  and place when the text changes.
- With scripting off it is hidden (`@media (scripting: none)`). With
  scripting on, a click before the island has loaded does nothing.

## Design

- `design/system/components/Button/README.md`: the secondary button, "用于…话题页的
  Copy link".
- `design/boards/Topic2.dc.html` (board 03) and
  `design/boards/Topic2Mobile.dc.html` (board 04). No board draws the
  copied or the refused text; "Copied" is issue #125's.
- `--control-min-height` from `src/tokens/supplement.ts`, through `Button`.

## Props

- `path`: the path to copy ("/topic/x"), built by code from the slug.
- `text`: text to copy as it is, in place of `path`: a docs code block's
  commands (ADR 0028, amendment of 2026-12-13). One of the two is given.
- `label`, `copied`, `failed`: the button's text before a click, after a
  copy, and after a refusal; finished text in the page's language.
- `state`: what to start as; for the catalog.

## States

- `default`: "Copy link".
- `copied`, `failed`: reached only by a click, given as a starting prop.
- `long`: a long label wraps inside the button.
- `code`: a code block's button ("Copy"), copying the block's text.
- `zh`, `ja`: each language's own text.

## Do not

- Pass a whole URL, or one that did not come from code.
- Show it as a link: it goes nowhere.
- Change the text back on a timer: the design has no such timing.
