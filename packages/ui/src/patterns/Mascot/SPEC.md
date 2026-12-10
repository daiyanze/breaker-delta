# Mascot

## Purpose

Delta the cat (black) and Breaker the gull (white), nine poses each, as one
inline SVG (#146). Server-rendered, not an island, and it does not move. The
newsstand cat (`NewsstandCat`, #118) moves three of Delta's poses; the
emails, the subscribe messages and the empty and error states will each
take the pose they need.

## Design

- `design/system/components/Mascot/README.md`; board 33
  (`design/boards/Mascots2.dc.html`), whose shapes and view boxes the poses
  are. The README calls the drawings drafts. A later drawing replaces a
  pose's shapes in `delta.tsx` or `breaker.tsx`, and with them the board (or
  `Mascot.test.tsx`, which compares the two), the pose's screenshots, and its
  width in `MASCOT_WIDTH` if that changes.
- Colours: `cat`, `gull-line`, `gull-wing`; `sun` (eyes, beak, legs),
  `ink-2` (the cat's fine lines, the post), `red` (the beak's spot, the
  letter's seal), `blue` (the water), `ink` (the edge Delta peeks
  over).
- From `src/tokens/supplement.ts`: `MASCOT_COLORS` (`--mascot-white`,
  `--mascot-pink`) and `MASCOT_WIDTH` (`--mascot-<mascot>-<pose>`, the widths
  board 33 draws).
- Where the board and the written design differ, the written design wins
  (#146): pure white is the gull's alone, so the cat's eye glints and the
  letter are the light `paper` in both themes; the gull's cheek is solid
  pink, since the lighthouse beam is the only translucent colour.
- The peeking head ends at the edge; the board covers it with a `paper`
  rectangle, which leaves a sliver of chin and shows on any other ground.
- The agent's choice (#146), for the owner: the far arcs and the call marks
  are `ink`, as the footer's gulls are, because `gull-line` is the same in
  both themes and has 1.13:1 against the dark `paper`. `tokens.json` says of
  `gull-line` "不跟随 ink" (does not follow `ink`), so this goes against its
  words for those two.
- For the owner: the README says the beak's tip has a red spot; board 33
  draws none on the open beak of `calling`, and neither does this.

## Props

- `mascot`: `delta` or `breaker`.
- `pose`: one of that mascot's own poses (`DELTA_POSES`, `BREAKER_POSES`).
- `label`: what the drawing shows, read out in its place; finished text in
  the page's language, with what the mascot is ("Delta the cat", "Breaker
  the gull"). Left out where the text beside it says the same; the drawing
  is then hidden from assistive technology.

## States

One per pose, the only thing that changes the drawing:

- `delta-napping`, `delta-half-awake`, `delta-standing`, `delta-walking`,
  `delta-stretching`, `delta-sitting`, `delta-behind`, `delta-curled-up`,
  `delta-peeking`.
- `breaker-far`, `breaker-flying`, `breaker-letter`, `breaker-standing`,
  `breaker-floating`, `breaker-front`, `breaker-behind`, `breaker-post`,
  `breaker-calling`.

The label is read out, not shown, so there is no `long`, `zh` or `ja` state.

## Do not

- Put two mascots in one illustration, or a mascot into another drawing that
  already has one.
- Dress a mascot, give it text, or let it speak.
- Use `cat`, `gull-line`, `gull-wing` or the `--mascot-*` colours anywhere
  else, or recolour a mascot from outside.
- Animate it here: a component that moves one (the newsstand) does it, under
  `prefers-reduced-motion: no-preference`.
