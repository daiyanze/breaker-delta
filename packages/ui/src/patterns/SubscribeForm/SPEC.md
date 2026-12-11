# SubscribeForm

## Purpose

The subscribe form in the footer of every public page (#145), in its six
states: resting, sending, sent, not an email address, already subscribed,
could not save. `Footer` renders it inside its own top row (#111). The form
and its messages are an island, client file
`/client/SubscribeForm.island.js`: it checks the address when the form is
sent, never while the reader types, and disables the button until the next
page comes. A `sent` answer replaces the form and is drawn on the server
alone, so it loads no script.

The server's answer to a post (`sent`, `invalid`, `already`, `failed`) is
decided by the subscription backend (#81), which renders the page with it
in `answer`. Nothing here sends a request of its own: a whole address is
posted by the browser as the form would be without scripts.

## Design

- `design/boards/Forms2.dc.html` (board 32): the six states, their texts
  and the rule that messages sit under the field, are read out, and never
  clear the typed address.
- `design/system/components/Button/README.md`: the solid button is only for
  subscribing; the secondary buttons ("Use a different address", "Not
  arriving? …") are `Button`'s `secondary`.
- `design/system/components/Mascot/README.md`: Breaker the gull carries
  "订阅成功"; the `sent` answer shows the `flying` pose, without a label,
  as the words beside it say what happened.
- `design/system/README.md`, "图标" (an 18px board, a line of about 1.8px)
  for the warning icon, and "颜色" (`red` for errors).
- The privacy link (#81) is a plain text link in `ink-2`, `blue` on hover
  like the footer's links; no board draws it (agent's choice). The trap
  field is clipped away the way `NextEdition` hides a name it reads out.
- Tokens: `headline-3` for the heading line, `button` for the submit
  button, `space-2` to `space-5`, `radius-none`; colours `ink`, `ink-2`,
  `paper`, `red`.
- From `src/tokens/supplement.ts`: `--control-height`, `--control-outline`,
  `--icon-size`, `--icon-stroke`, and `SUBSCRIBE` (`--subscribe-*`): the
  gull's width, the line under a field in error and the error's weight,
  taken from board 32 as drawn (agent's choice, #145).
- Where this differs from the board: the gaps are the nearest `space-*`
  (board 10px, here 12px; board 16px beside the gull is `space-4`). The
  sending field is read-only, not `disabled`: a disabled field is left out
  of the post. The heading line is `headline-3` as in the footer (#111);
  the board's sheet draws it at the same 30px.
- The pointer's target (#141): the privacy link keeps its look and takes a
  hit area at least `control-min-height` each way, an `::after` inset by
  `--control-hit-inset` (`CONTROL.hitInset`).

## Props

- `id`: the field's id, unique on the page; the message's is
  `<id>-message`. `Footer` passes its own.
- `action`: where the form posts.
- `label`, `placeholder`, `button`: the heading line (the field's label),
  an example address, the button's text.
- `sending`: the button's text while sending ("Sending…").
- `invalid`: the message for an address that is not whole.
- `value`: the address the reader typed, kept in the field with an answer.
- `answer`: the server's answer to the last post: `sent` (its bold
  `title`, `text`, and `again`, the link back to an empty form), `invalid`,
  `already` (`text`, and an optional `resend` form's `action` and button
  `text`), `failed` (`text`, and `retry`, the button's text in its place).
- `start`: `"sending"` for the catalog's state that a press reaches;
  pages leave it out.
- `since`: the bot check's time (#81), when the page was rendered (epoch
  ms as text; a page from a cache gets the time the site hands it out,
  #554), posted as the hidden field `since`; the backend refuses a
  post sent too soon after it (`subscribeMinFillSeconds`). It is not
  signed, so it stops only naive bots that post the form as served at
  once. Left out, no field.
- `trap`: the bot check's trap (#81), the label of a text field named
  `website` that is clipped off the screen, out of the tab order
  (`tabindex="-1"`, `autocomplete="off"`) and hidden from screen readers
  (`aria-hidden`), so a person leaves it empty and a bot that fills every
  field does not. Left out, no field.
- `privacy`: a short text link to the privacy policy, `href` and `text`,
  on its own row inside the form (#81, from #87). Left out, no link.
- `art`: Breaker carrying a letter at the end of the heading line, the
  landing page's (ADR 0026, section 12; `design/landing/`, 104px wide,
  `SUBSCRIBE.letterGull`): what the drawing is, read out in its place. The
  `sent` state shows the flying gull instead, so the form has one mascot at
  a time. Left out (the site's footer), no drawing.
- `choice`: what to subscribe to, when there is more than one (the landing
  page with two or more live beats, ADR 0026 section 5): a `label` on its
  own row (`small`, `ink-2`), then a select posted as `name` on its own row
  too, so the field keeps its width beside the button on a phone, the
  field's height and frame, with `options` and the chosen `value` (the first when
  left out). It is never disabled while sending, since a disabled field is
  not posted. Left out, no select.

All text is finished text in the page's language.

## States

- `resting`: before anything is typed.
- `sending`: reached by a press of the button, so a starting prop.
- `sent`: the gull, the message and the secondary button.
- `invalid`: "reader@example" kept, the field marked, the message with
  the warning icon.
- `already`: the plain message and the secondary resend button.
- `failed`: the error with its icon, the button reading "Try again".
- `long`: a long heading line and address, and a long message and resend
  button, so the wrapping is in the shot.
- `zh`, `ja`: each language's own text, in the `invalid` state, the one
  with the most text.
- `page`, `page-ja`: the form as the footer renders it (#81): the privacy
  link under the field, and the bot check's two fields, which do not show.
- `landing`: the landing page's form, with Breaker carrying a letter.
- `choice`, `choice-zh`, `choice-ja`: the landing page's form with two live
  beats, a sample, since there is one today; Chinese with the second
  chosen.

A server's answer arrives on a new page with its message already in the
status region, which a screen reader does not read out by itself. So with
an answer the field has `autofocus` (its `aria-describedby` is the
message), and in `sent` the message itself has it (`tabindex="-1"`). This
works without scripts. The resend form posts the address the server
answered for (`value`), not what the field holds after an edit.

## Do not

- Validate while the reader types, or clear the field on an error.
- Show an error by colour alone: the icon and the words go with it.
- Put a second solid button beside it, or send the address with a request
  of its own: the post is the browser's, and the answer is the server's
  (#81).
- Put the form on a page whose site sends no email (`Footer` leaves it
  out).
