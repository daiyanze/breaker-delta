# NewsBox

## Purpose

The newspaper box: a standing vending box at the top of the front band's
right rail (after the headlines on phones), in place of the newsstand strip
that used to open the front page. It shows which edition the page shows,
holds the subscribe form where a reader sees it without scrolling, and
offers the last few editions. Used by the front page (`apps/web`). Not an
island itself; the form (`SubscribeForm`) and the countdown (`NextEdition`)
inside it are.

## Design

- `design/system/components/NewsBox/README.md`: the design the owner chose
  on 2026-12-12 from the front page redesign proposal (kiosk no. 6, "the
  vending box with a rack", with Delta napping on top). Not on the boards.
- `design/system/components/Mascot/README.md` for Delta (`napping`) and
  Breaker (`letter`, drawn by `SubscribeForm`'s `art`).
- `design/system/components/EditionPaper/README.md` for the rack's papers.
- Tokens: the box is `--control-outline` `ink` on `paper` with
  `--shadow-paper`; the sign is `red` with `paper` text at the label size;
  the window is `tint` with a `--rule-thin` `ink` border, its headline in
  the clip headline type; the rack is set off by a `--rule-thin` rule. The
  cat is the Mascot's own size for the pose, at most half the box. The box
  is at most `--rail` wide. In the slot the form's heading line is the clip
  headline's size. No value of its own.

## Props

- `name`: the section's name, read out; finished text.
- `sign`: the red sign's words.
- `edition`: the edition the page shows: `title`, `facts` (one line), and
  `headline` with its own `lang` (the tallest wave's; left out with no wave
  up). The headline is the page's choice of text, rendered as text.
- `back`: the way back to the latest edition, on an older edition's page.
- `subscribe`: `SubscribeForm`'s props; left out when the site sends no
  email, and then there is no slot.
- `rackLabel`, `papers`: the rack's name and its `EditionPaper`s, newest
  first.
- `next`: `NextEdition`'s props.
- `earlier`: the link to the whole newsstand.

## States

- `default`: the 14:00 edition with three earlier papers.
- `sent`: after a post, the form's `sent` answer in the slot.
- `older`: an older edition's page: the way back, its paper marked.
- `noMail`: no slot.
- `first`: no wave and no earlier run: no headline, an empty rack.
- `long`: long sign, title, headline and link.
- `zh`, `ja`: each language's own text.

## Do not

- Put a second mascot in it: Delta on the lid and Breaker in the form are
  the two.
- Give the window a link or a control other than `back`: it is a window.
- Use it on a page other than the front page without a design for it.
