# DeskSignIn

## Purpose

The content of the desk's sign-in page (#152): Delta the cat on the left
and, beside it, "Open the desk" over what the configured sign-in method
and its outcome call for (board 45: "Only the middle of the page changes;
the bar, the cat and the layout stay"). Used by the sign-in page and the
pages that say why the desk did not open (`apps/web/src/core/pages/desk.tsx`),
under the desk's `DeskBar`. Not an island: the password is a plain form
that posts to the address the page gives.

## Design

- `design/boards/DeskSignin2.dc.html` (board 45): the layout, the cat's
  column and width, the text column, the heading, the password field, the
  failures with the warning icon in `red`, the disabled button while
  sign-in is paused, the identity sentence with the name strong, and the
  button that goes to the desk.
- `design/system/components/Mascot/README.md`: Delta the cat, the
  `sitting` pose ("正面坐着"), the board's "sitting, facing you"; `cat`
  lifts the body in the dark theme so it stays visible.
- `design/system/components/Button/README.md`: the solid button for the
  page's one main action (open the desk, or go to it); disabled as board
  45 draws it (`Button`'s `disabled`).
- `design/system/README.md`, "版式": one column on phones; the two
  columns from the two-column breakpoint.
- Tokens: `headline-lead`'s line, weight and tracking for the heading
  (`--cjk-title-*` in Chinese and Japanese); `ink-2` for the intro and the
  note, `small` for the note; `red` and the `button` weight for a failure,
  `--icon-size` and `--icon-stroke` for its icon; `--control-height` and
  `--control-outline` for the field, `paper` behind it, `red` once a try
  was wrong; `space-2` to `space-8`.
- From `src/tokens/supplement.ts`: `DESK_SIGN_IN` (`--desk-sign-in-*`):
  the cat's column (200px) and width (170px), the text column (460px) and
  the heading's 64px, as board 45 draws them; `PAGE_HERO.titlePhone` for
  the heading on phones; `MASCOT_WIDTH.deltaSitting` for the cat on phones.
- The page's own tree holds no SVG: the cat is drawn in a declarative
  shadow root that links the same stylesheet (`CLIENT.css`), so it still
  takes the theme through the inherited colour variables, and the warning
  icon is the alert's `::before`, a mask over `currentcolor` (one even-odd
  path, no colour of its own). The desk sign-in checks read every element's
  text and cannot read an SVG element's (agent's choice, #152).
- Where this differs from the board: the board has no phone width, so on
  phones the cat sits above the text at board 33's width, as the
  unsubscribe page's gull does (boards 30 and 31). Gaps with no token take
  the nearest `space-*` (18px is `space-4`, 6px `space-2`, 12px `space-3`,
  the page's 48px `space-7`). The field turns `red` once a try was wrong,
  as the subscribe form's does; the board draws only `aria-invalid`.

## Props

- `title`: the page's one `h1`, "Open the desk".
- `intro`: what the desk is, under the heading; optional (the password
  form shows it).
- `message`: a plain sentence: who is signed in, or why the desk does not
  open here. A string, or `[before, name, after]` to draw the name strong.
- `password`: the form's `action`, the field's name (`field`) and `label`,
  the `button`'s text; `invalid` after a wrong try; `paused` while sign-in
  is paused (no field, the button disabled).
- `alert`: a failure, in `red` with the warning icon, `role="alert"`;
  under the field when there is a form. A string or `[before, name, after]`.
- `go`: the link that goes to the desk, `href` and `text`, drawn as the
  solid button.
- `note`: last, small and `ink-2`: where the password is, or whom to ask.

All text is finished text in the page's language; `@bd/ui` holds no
string.

## States

- `default`: the password form.
- `wrong`: after a wrong try: the field invalid, the failure under it.
- `paused`: after too many tries: no field, the button disabled.
- `local`, `access`, `proxy`: the methods without a password: the identity
  and the button to the desk.
- `local-other`: this machine only, from another address: one sentence.
- `unlisted`: signed in but not on the list: the failure and whom to ask.
- `long`: an address longer than a phone's row, which breaks.
- `zh`, `ja`: each language's own words, the wrong try.

## Do not

- Offer a way to recover the password by email, or a link about it: the
  note says where the password is.
- Show a way in (a field or the button to the desk) on a refusal.
- Put a second mascot, a script or a second `h1` in it.
- Restyle the cat or the failure colour per page.
