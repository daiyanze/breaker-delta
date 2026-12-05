# SubscriptionPrefs

## Purpose

The content of the subscription preferences page (#149, boards 39 and 40):
where a subscriber changes how often the editions come. The email's
"Switch to weekly" and "Switch to daily" links and the confirmation page's
button have already made the change when it shows, so it opens with a
yellow notice that says what changed and when the next email arrives, with
an undo button. Under the page's title, a band with Breaker standing in the
rail and, beside him, a heading, who the page is for, one form with the
three editions as native radio options, the emails' language and a save
button, and why there is no password. Not an island. The undo and the save
are plain forms that post to the addresses the page passes, with the
hidden fields it passes (the link's token); the save form posts `edition`
(`daily`, `weekly` or `none`) and `language`. The route, the token and the
change are the subscription backend's (#81), which is not built yet:
`subscriptionPage` (`apps/web/src/core/pages/subscription.tsx`) renders it
for #81's route; no route serves it until then.

## Design

- `design/boards/Prefs2.dc.html` and `design/boards/Prefs2Mobile.dc.html`
  (boards 39 and 40): the layout, the texts, the notice, the options' frames,
  the chosen option's thicker frame on `tint`.
- `design/system/components/Mascot/README.md`: Breaker the gull carries
  the mail; the `standing` pose, as the boards draw.
- `design/system/README.md`, "版式": a band under a rule, the rail at most
  `rail` wide, one column on phones with the rail above.
- `design/system/components/Button/README.md`: `solid` for the page's one
  main action, saving.
- Tokens: colours `sun` and `on-sun` for the notice (the token says `sun`
  marks what is picked, `on-sun` the text on it), `ink`, `ink-2`, `tint`,
  `paper`; `section` for the heading (`--phone-section-size` on phones);
  `small` for the group's name, the language's label, the options'
  descriptions and the footnote; `rule-heavy`, `rule-thin`, `rail`,
  `space-1` to `space-8`; `--control-height`, `--control-min-height` and
  `--control-outline` for the list and the undo button.
- From `src/tokens/supplement.ts`: the title is the page header's
  (`PAGE_HERO`), which the boards draw at the same sizes;
  `SUBSCRIPTION_PREFS` (`--subscription-prefs-*`): Breaker's widths (150px,
  90px on phones), the column's 640px, the notice's weight 600, the
  options' 19px names, the chosen option's 3px frame, the radio's 22px and
  its 3px drop, the list's 280px, taken from the boards as drawn (agent's
  choice, #149); `--cjk-*` for the heading in Chinese and Japanese.
- Where this differs from the boards: gaps with no token take the nearest
  `space-*` (the notice's 14px and 18px are `space-3` and `space-4`, the
  options' 16px and 18px `space-4`, the radio's 14px gap `space-3`, the
  list's 14px side padding `space-3`, the gull's 22px gap on phones
  `space-5`). The undo button has a thin `on-sun` frame, where the board
  draws underlined text only, so it reads as a control on `sun` (3:1) in
  both themes. The page title's spacing is `MailAnswer`'s, as on the other
  pages a link in an email lands on.

## Props

- `id`: unique on the page; the heading's id is `subscription-prefs-<id>`,
  the language list's `subscription-prefs-<id>-language`.
- `title`: the page's `h1`.
- `notice`: `text`, what changed and when the next email arrives; `undo`,
  its form's `action`, hidden `fields` and button `text`.
- `heading`: the band's heading.
- `note`: who the page is for. It holds the reader's address: whether the
  page shows it is the backend's call (#81).
- `form`: the save form's `action` and hidden `fields`.
- `editions`: the group's name (`legend`), the three `options` (`value`,
  `title`, `text`) and the `chosen` value.
- `language`: the list's `label`, its `options` (`value`, `text`, `lang`)
  and the `chosen` value.
- `save`: the save button's text.
- `footnote`: why there is no password.
- `mascot`: the rail's drawing, a `Mascot`'s props; leave its `label` out
  when the heading names Breaker.

All text is finished text in the page's language.

## States

- `default`: board 39's text: after "Switch to weekly", every Monday chosen.
- `daily`: after "Switch to daily", every morning chosen, the next one
  tomorrow.
- `long`: a long notice and a long address, so the wrapping is in the shot.
- `zh`, `daily-zh`, `ja`, `daily-ja`: each language's own text after each
  link; the heading is upright in weight 500, not italic, on a page in
  that language.

## Do not

- Render it before the backend has made the change the notice states
  (#81), or with "not at all" chosen: choosing it unsubscribes and leads
  to the unsubscribed page (`MailAnswer`).
- Replace the native radios or the list with scripted controls: the arrow
  keys, Space and Tab work because they are native.
- Ask for a password or a second confirmation: the link's token is enough.
- Put a second mascot, a second band or a script in it.
