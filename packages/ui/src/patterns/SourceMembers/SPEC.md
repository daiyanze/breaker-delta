# SourceMembers

## Purpose

"Who is inside" on a source group's page (#136): the names of the feeds,
accounts or outlets the group reads. However many there are, the group
counts as one source (invariant 3), and this band shows what that one
source is made of. Not an island.

## Design

- Boards 22 (`design/boards/SourceDetail2.dc.html`) and 23
  (`design/boards/SourceDetail2Mobile.dc.html`), "Who is inside".
- Tokens: `hair`, `rule-thin`, `space-7` (the boards' 48px between
  columns). From `src/tokens/supplement.ts`: `SOURCES` (`membersColumn`,
  the 260px a column needs; `memberPad`, a name's 10px above and below;
  `name`, the 19px a name is set in, as on the sources page).
- Board 22 sets two columns and board 23 one. A single rule (`columns: 2`
  at least `membersColumn` wide) gives two where they fit and one at a
  phone's width.
- Departure from the boards: the note under the name gives the count
  ("17 names, read as one source."), not the boards' "12 feeds. Sample
  names.", since the read model does not say whether a member is a feed,
  an account or an outlet.

## Props

- `id`, `name`, `note`: the band's, finished text in the page's language.
- `members`: the names, in the read model's order
  (`SourceDetail.memberNames`).

## States

- `default`: twelve of the `busy` fixtures' official blogs (board 22 draws
  twelve).
- `few`: a group of two, Google News' topics.
- `long`: a long name and one long word.
- `zh`, `ja`: each language's band text; the names stay as they are.

## Do not

- Translate or rewrite a member's name: it is the source's own.
- Link a name: the read model gives no address for a member.
- Show the band for a group with no member names.
