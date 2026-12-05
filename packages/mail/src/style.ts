/**
 * The values emails are drawn with: literals from `@bd/ui/tokens`, light
 * theme only (ADR 0020, section 7). Gmail strips CSS custom properties and
 * `@font-face`, so a value is written out, never `var(`, and a font is the
 * token's stack, which ends in Georgia or the system's fonts: nothing the
 * text needs is a web font.
 */
import { colorOf, size, type TypeStyle, typeStyle } from "@bd/ui/tokens";
import type { CSSProperties } from "react";

/** The email's width: the EmailTemplate README's 600px, one column. */
export const WIDTH = 600;

export const PAPER = colorOf("paper", "light");
export const INK = colorOf("ink", "light");
export const INK_2 = colorOf("ink-2", "light");
/** Text on the dark footer: the paper colour on ink, as board 29 draws it. */
export const DARK_TEXT = PAPER;
export const RULE = size("rule-heavy");

/** Board 29's padding: 32px at the sides, 24px and 16px between parts. */
export const SPACE = {
  md: size("space-4"),
  lg: size("space-5"),
  xl: size("space-6"),
} as const;

/** A type style as inline style properties. */
export function font(name: TypeStyle): CSSProperties {
  const t = typeStyle(name);
  return {
    fontFamily: t.family,
    fontSize: t.size,
    lineHeight: t.lineHeight,
    fontWeight: t.weight,
    fontStyle: t.style,
    letterSpacing: t.tracking,
  };
}
