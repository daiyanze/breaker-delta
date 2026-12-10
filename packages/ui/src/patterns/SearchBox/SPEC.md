# SearchBox

## Purpose

The search page's header (#142): a form whose large search box is the
header itself, its label the page's one `h1`, then the sentence that says
how much matched and the filters, one per section with its count. Used by
the search page in `apps/web`. Not an island: the form is a plain GET to
the page's own address, so a result page is a URL that can be shared.

## Design

- Boards 26 (`design/boards/Search2.dc.html`), 27
  (`design/boards/Search2Mobile.dc.html`) and 28
  (`design/boards/SearchNone2.dc.html`), the first section of `<main>`.
- The filters are the `Filters` primitive, the button a `solid` `Button`.
- Tokens: the label `small` in `ink-2`; the box in the display family over a
  `rule-heavy` `ink` rule; the sentence `lead-body`'s size on desktop and
  line in `ink-2`; `space-3` to `space-7` for the gaps and the padding (board
  26: 48px above, 40px below; board 27: 28px).
- From `src/tokens/supplement.ts`, `SEARCH`: the box's size (`query`,
  `queryPhone`), weight, tracking, line and bottom padding, its starting
  width (`queryBasis`), the sentence's phone size (`summaryPhone`) and its
  widest line (`measure`).

## Props

- `action`: the search page's path in the page's language.
- `label`: the box's label and the page's heading, finished text.
- `query`: the query as the reader typed it; empty before a search.
- `button`: the button's text.
- `summary`: how much matched, finished text; left out with no query or
  nothing found. Rendered with `role="status"`, as board 26's `aria-live`.
- `filters`: `Filters`' props; left out with no query or nothing found.

## States

- `default`: board 26's header for "chipmaker", with the sentence and the
  four filters.
- `blank`: the page before a search: the box alone, empty.
- `none`: board 28's header: the query and nothing under it.
- `long`: a query wider than the box and counts in five digits, to show
  that the box and the sentence never scroll sideways.
- `zh`, `ja`: each language's own text.

## Do not

- Run a script to search as the reader types: each search is a page load,
  and the page's title carries the new count.
- Put a second `h1` on the page: the label is its heading.
- Restyle the filters or the button here; they are the primitives'.
