# DeskMail

## Purpose

The desk's Mail tab (#156): the next edition (preview, test, hold), the
composer for a hand-written email, delivery settings with the domain
check, the table of recent sends, and the subscribers block with Find,
export, delete and "Add people by hand". Used by the desk page
(`apps/web/src/core/pages/desk-mail.tsx`) as the sixth tab's content. Two
parts are islands: the composer (`/client/MailComposer.island.js`) and the
add form's live count (`/client/MailAdd.island.js`); the rest is drawn on
the server and works without scripts.

## Design

- `design/boards/DeskMail2.dc.html` (board 49): the six blocks and their
  order, the framed next edition that turns yellow while held, the
  templates as four cards in a row, the preview beside the form, the
  delivery form, the sends table, the four counts in a row.
- `design/boards/ComposerFields2.dc.html` (board 52): each template's
  fields; `design/boards/EmailTpls2.dc.html` (board 50): what the preview
  shows.
- `design/system/components/DeskTabs/README.md`: controls at least 44px
  (`control-min-height`), the desk's field (thin `ink` frame, `paper`).
- Tokens: `space-1` to `space-7`, `rule-thin`, `rule-heavy`, `ink`,
  `ink-2`, `hair`, `paper`, `red`, `sun`, `on-sun`, `tint`,
  `type-headline-3-*`, `type-clip-headline-*`, `type-small-size`,
  `phone-section-size`, `desk-control-weight`; `DESK_MAIL` in
  `src/tokens/supplement.ts` (measure, frame, form, preview, count, field).

## Props

- `next`: the next edition's lines, its three actions (paths and labels)
  and, once asked, the test's address field; `held` turns the frame yellow.
- `write`: the block's title and sentence, and the composer's props
  (`MailComposerProps`): templates with their fields, audiences with
  counts by language, labels.
- `delivery`: the form's path, settings version, each field's label and
  value, the time zones offered, the SMTP values from the configuration
  (never a password), the domain check's lines and button.
- `sends`: the seven headings and the rows, finished text.
- `subscribers`: the counts, Find, the person found (with "Resume
  sending" when a confirmed address is paused) or the delete question,
  the list export, and the add form (`MailAddProps`) with what the last
  add did.
- `unavailable`: a sentence shown instead of the actions where there is
  no list.

All text is finished text in the desk's language; `@bd/ui` holds no
string table.

## States

- `default`: the tab as it opens.
- `held`: the edition held, the frame yellow and "Release".
- `test`: "Send me a test" asked, the address field shown.
- `found`: a person found, and the domain check with a failing line.
- `paused`: a paused person found, with "Resume sending".
- `delete-asked`: the question before a delete.
- `added`: after an add, with the skipped addresses.
- `no-sends`: an empty sends table.
- `unavailable`: no list to send to.

## Do not

- Put an address in a link or a query: every form that carries one posts.
- Add a field for a secret: SMTP's password and sender keys live in the
  configuration and are only said to be set or not.
- Let the preview follow the desk's dark theme: emails are light only.
