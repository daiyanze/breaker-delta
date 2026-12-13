# NewsstandCat

## Purpose

Delta the cat on the newsstand's roof (#118), at the right end of the
roof's row in `Newsstand`. Lying with its paws tucked in and its eyes shut,
the tail flicking every 7 seconds; one click and its eyes half open and its
tail wags; a double click and it stands, jumps behind the stand, and jumps
back after 5 seconds to lie down again. The landing page's first screen
has the same cat on its newspaper box (`LandingHero`, owner, 2026-12-12).
An island:
`/client/NewsstandCat.island.js`. Decoration: `aria-hidden`, not focusable,
nothing a keyboard can reach.

## Design

- `design/system/components/Newsstand/README.md` ("猫") and
  `design/system/components/Mascot/README.md`; boards 01
  (`design/boards/Front2.dc.html`) and 02
  (`design/boards/FrontMobile.dc.html`).
- The drawings are the Mascot's own poses, not redrawn: `napping` (asleep),
  `half-awake` (one click), `standing` (the jump). Lying, no legs show (the
  paws are tucked in); standing, no haunch line (the standing pose has
  none). Only one pose shows at a time.
- From `src/tokens/supplement.ts`: `NEWSSTAND_CAT` (`--newsstand-cat-*`),
  the width, the roof line, the flick, the wag, the time awake and the two
  jumps, each checked against the boards in `tokens.test.ts`; the 7 and 5
  seconds are the issue's. The box is `--newsstand-roof` high. The
  keyframes' stops are the boards' (`tail`, `hopaway`, `hopback`).
- What lies below the roof line is cut off (`clip-path`, with the roof's
  height above for the jump). Away, the cat ends 64px down, below the line
  by more than the standing cat's height, and `visibility: hidden`: not one
  pixel of it is drawn (measured in Chromium, the PR).
- With reduced motion it does not move: every animation and every rule
  that reads the state is inside `prefers-reduced-motion: no-preference`,
  and the island ignores clicks.
- Where the boards and the issue differ, the issue wins: the boards make
  the cat a `<button>` with a label that tabs and reads out; here it is
  hidden from assistive technology and takes no focus ("screen readers
  skip it").
- The boards also blink the shut eyes (`.eye`, 4.6 s); the README and the
  issue do not ask for it and it is left out.
- The agent's choice (#118): the click on the way to a double click is not
  held back. The browser sends click, click, dblclick; the cat wakes for
  the moment between and then stands, as the board does, and a single
  click never waits for the double-click time.
- The agent's choice (#118): the cat is drawn only where the room the sign
  and the way back leave holds all of it (`styles/papers.ts`); elsewhere
  it is left out, never cut or over the sign. With the English sign that is
  from 390 wide on the latest edition and from 768 on an older one (where
  "Latest" stands beside the sign); with the Chinese and Japanese signs,
  from 320 on the latest and from 375 on an older one (the widths measured
  were 320, 360, 375, 390, 768, 960, 1280 and 1440).

## Props

None: it has no text, and every state is reached by clicks.

## States

- `default`: lying asleep. Awake, standing and away are reached only by
  clicks and only with motion allowed; the screenshots are taken with
  motion reduced, where the cat lies asleep whatever its state, so they are
  not states.

## Do not

- Give it a label, a role, a tab stop or a keyboard action: it is
  decoration, and nothing on the page is reached only through it.
- Draw the cat here: change the Mascot's poses.
- Move it outside `prefers-reduced-motion: no-preference`.
- Put it anywhere but a newsstand's roof: the front page's `Newsstand`,
  and the newspaper box on the landing page's island (`LandingHero`, which
  gives `--newsstand-cat-*` in shares of the island's width).
