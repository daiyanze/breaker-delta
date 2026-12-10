# LandingCall

## Purpose

The body of a landing page section that ends in one action (ADR 0026;
#486): "Were we right?" (a large statement, a sentence, the button to the
beat's track record) and "Run your own" (a sentence, the command, the
button to the repository). Server-rendered. Only `apps/landing` uses it,
inside a `Band`.

## Design

- `design/landing/LandingEn.dc.html`, `LandingZh.dc.html`,
  `LandingJa.dc.html`: the "Were we right?" and "Run your own" sections.
- `LANDING_SECTIONS` in `src/tokens/supplement.ts`: the statement's clamp
  (36px, 5vw, 64px; line 1.16), the sentences' measure (640px), the
  command's line (1.5). The statement's weight and tracking are
  `headline-lead`'s (-0.03em; 0 on a Chinese or Japanese page, through
  `base.css`, as their boards).
- Spacing rounds to the scale: the boards' 20px gap is `space-4` (16px),
  the command's 14px and 18px padding `space-3` and `space-4`.
- The command is in a `control-outline` frame in `ink`, at the body size,
  in the browser's code face: the tokens name no monospace family, as in
  `RunYourOwn`. It scrolls sideways rather than leave the page, so it
  takes keyboard focus (`tabindex="0"`) as a named region, a `<section>` around the `<pre>` (`commandLabel`).
- The button is the outlined `Button`.

## Props

Finished strings in the page's language.

- `statement`: the large line, when the section has one.
- `text`: the sentence.
- `command`: a command shown as code, when the section has one.
- `commandLabel`: the command box's name for assistive technology, with
  `command`.
- `link`: the button's address and label.

## States

- `record`: "Were we right?" in English.
- `run`: "Run your own" in English, with the command.
- `long`: a command longer than the column at the catalog's width, which scrolls.
- `recordZh`, `recordJa`: the statement in Chinese and Japanese.
- `runZh`: "Run your own" in Chinese.

## Do not

- Do not put more than one action here: the boards give each section one.
