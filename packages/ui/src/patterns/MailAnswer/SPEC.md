# MailAnswer

## Purpose

The content of the page a link in an email lands on (#145): "You are
unsubscribed.", boards 30 and 31. The page's title, then a band with a
mascot in the rail and, beside it, a heading, what happened, what else the
reader can do, the buttons that do it, and a link to the front page. Not an
island. Each button is a plain form that posts to the address the page
passes, with the hidden fields it passes; the page and those addresses are
the subscription backend's (#81), which is not built yet, so no page uses
this today. Boards 36 to 38 (confirmed, link expired, #148) draw the same
layout.

## Design

- `design/boards/Unsub2.dc.html` and `design/boards/Unsub2Mobile.dc.html`
  (boards 30 and 31): the layout, the texts, the gull's widths (200px,
  110px on phones).
- `design/system/components/Mascot/README.md`: Breaker the gull carries the
  unsubscribe page ("退订页"); the `flying` pose, as the boards draw.
- `design/system/README.md`, "版式": a band under a rule, the rail at most
  `rail` wide, one column on phones with the rail above.
- `design/system/components/Button/README.md`: the default button for the
  two choices; `solid` only for a page's one main action.
- Tokens: `section` for the heading (`--phone-section-size` on phones),
  `rule-heavy`, `rail`, `space-3` to `space-8`; colours `ink`, `ink-2`.
- From `src/tokens/supplement.ts`: the title is the page header's
  (`PAGE_HERO`, `--page-hero-title-*`), which the boards draw at the same
  sizes; `MAIL_ANSWER` (`--mail-answer-*`): the mascot's widths, the first
  paragraph's 19px and the 34em measure, taken from the boards as drawn
  (agent's choice, #145); `--cjk-*` for the heading in Chinese and Japanese;
  `--control-min-height` for the front-page link.
- Where this differs from the boards: gaps with no token take the nearest
  `space-*` (board 20px and 22px are `space-5`, 40px under the title is
  `space-6`, 28px on phones is `space-5`, as in `PageHero`). The front-page
  link is 44px high, as every control is (#112).

## Props

- `id`: unique on the page; the heading's id is `mail-answer-<id>`.
- `title`: the page's `h1`.
- `heading`: the band's heading.
- `lead`: what happened. It may hold the reader's address: whether the page
  shows it is the backend's call (#81).
- `note`: what else the reader can do; optional.
- `actions`: each button's form `action`, its `text`, its hidden `fields`,
  and `solid` for the page's one main action; optional.
- `home`: the link under the buttons, `href` and `text`.
- `mascot`: the rail's drawing, a `Mascot`'s props; leave its `label` out
  when the heading names it.

All text is finished text in the page's language.

## States

- `default`: board 30's text, two buttons.
- `long`: a long title, heading, address and button, so the wrapping is in
  the shot.
- `zh`, `ja`: each language's own text; the heading is upright in weight
  500, not italic, on a page in that language.

## Do not

- Ask the reader to confirm the unsubscribe on this page: the link has
  already done it (board 30: "You do not need to confirm anything").
- Put a script, a second mascot or a second band in it.
- Render it before the backend has done what it says (#81): the title
  states a fact.
