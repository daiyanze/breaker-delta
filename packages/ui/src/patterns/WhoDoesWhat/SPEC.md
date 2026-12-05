# WhoDoesWhat

## Purpose

"Who does what?" on the about page (#132): what a model wrote beside what
code decided. It is the only place the site shows that comparison
(`design/system/README.md`, page list: "「模型写了什么、代码决定了什么」的
对照在这里"); the topic page keeps one small line linking to it
(`/about#who`). A band of its own. Server-rendered, not an island.

## Design

- Boards 09 (`design/boards/About2.dc.html`) and 10
  (`design/boards/About2Mobile.dc.html`), the band `#who`.
- Tokens: `ink` and `rule-thin` for the box's frame, `tint` for the code's
  side ("对照栏底色"), `hair` between items, `clip-headline` for a side's
  heading (the boards draw 24px at weight 800, the style's size at 600),
  `small` and `ink-2` for the line under a list, `space-2`, `space-3`,
  `space-5` (the boards pad 22px by 24px).
- Departure from the boards: their sides are `flex: 1 1 260px` and wrap,
  so whether they stand side by side depends on the content's width. Here
  they are one column below the two-column breakpoint
  (`TWO_COLUMNS_FROM`) and two from it.
- Departure from the boards: the model's line "Provider 1 in the chain,
  prompt summarize@v4." is not shown: the read contracts carry no provider
  or prompt. The code's line "Every echo below is a link we actually
  fetched." speaks of a topic page's echoes; on the about page there are
  none below, so the page words it for a topic page.
- No motion.

## Props

- `id`, `anchor`, `name`, `note`: the band's; `anchor` is `who`, which the
  topic page links to.
- `model`, `code`: each `{ title, items, note? }`, finished text.

## States

- `default`: board 09's lists, the code's with its line.
- `long`: long headings, a long word, a short list beside a long one.
- `zh`, `ja`: the site's Chinese and Japanese text.

## Do not

- Use it on any page but the about page: the topic page links here.
- Name a model, a provider or a prompt the read contracts do not give.
