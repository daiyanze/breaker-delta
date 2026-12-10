# DeskPreview

## Purpose

The step before a desk action that changes public content is sent (#140:
it "shows how it will look in public before it is submitted"). It shows
the public look, drawn by the public page's own component, and a form that
sends the action as previewed. Used by the desk page's Verdicts and
Corrections tabs (`apps/web/src/core/pages/desk-tabs.tsx`).

## Design

- `design/boards/Admin2.dc.html` (board 24): the Corrections tab's note
  "shown publicly on the topic page" and its dark "Publish the correction"
  (`Button` `solid`); the board draws no preview step, so the look is the
  public page's own (board 03's correction notice, board 44's stub).
- Tokens: `space-3` to `space-5`, `rule-thin`, `hair`, `ink`, `ink-2`,
  `type-section-size`, `type-small-size`, `font-display`.

## Props

- `title`, `note`: the heading and what sending does, finished text.
- `children`: the public look, the public page's component.
- `action`, `fields`: where the form posts and what it carries, hidden.
- `button`: the send button's text.
- `back`: the link back to change it.

## States

- `default`: a correction note as the topic page's Notice.
- `verdict`: an overruled verdict as the topic page's ticket stub.

## Do not

- Draw the public look with anything but the public page's component.
- Send without the fields that were previewed.
