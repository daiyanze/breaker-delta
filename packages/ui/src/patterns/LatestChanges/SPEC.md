# LatestChanges

## Purpose

"Just changed": the latest few changes (a wave formed, rising, a summary
updated, a correction, a withdrawal, a verdict, a wave gone flat) in the
front band's right rail, under the newspaper box, with a link to the
Changes page. It fills the rail beside the headlines with what is new
since a reader last looked. Used by the latest front page (`apps/web`).
Not an island.

## Design

- `design/system/components/LatestChanges/README.md`: from the front page
  redesign proposal the owner approved on 2026-12-12. Not on the boards.
- `design/system/components/ChangeRow/README.md` for each row.
- Tokens: the heading is the section style over a `rule-heavy` `ink` rule,
  as the index's; rows are parted by a `rule-thin` `hair` rule with
  `space-3` above and below; at most `--rail` wide; a row's title is the
  body size in the display face. No value of its own.

## Props

- `id`: unique on the page; the heading is `<id>-name`.
- `name`: the heading, finished text.
- `rows`: each change's `ChangeRow` props, newest first. The page decides
  how many.
- `all`: the `href` and text of the link to the Changes page.

## States

- `default`: five changes of five kinds.
- `one`: a single change.
- `long`: a long heading, tag, title, detail and link.
- `zh`, `ja`: each language's own text.

## Do not

- Expect a row's line of detail to show: the list is a digest, and the
  detail is hidden here; the Changes page shows it.
- Render it with no row: the page leaves it out.
- Put it in a column wider than the rail: its rows are laid out as on
  phones.
