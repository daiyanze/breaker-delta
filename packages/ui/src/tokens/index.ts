/**
 * `@bd/ui/tokens` (ADR 0020, section 5): the Tide Paper tokens as values and
 * as CSS. The values are `tokens.gen.ts`, generated from
 * `design/system/tokens.json`, plus the few the design states only in prose
 * (`supplement.ts`). No JSX, no DOM and no runtime API, so emails and share
 * cards can import it.
 *
 * Themes: the system's choice by default, and `<html data-theme="light|dark">`
 * overrides it either way.
 */
import { CJK_LANGUAGES, cjkFamilies } from "./fonts.ts";
import {
  ABOUT,
  BACK_ISSUES,
  BEAT_CARD,
  CHANGE_ROW,
  CJK,
  CLASSIFIED,
  CLIPPINGS,
  CONSENT_BAR,
  CONTROL,
  DESK,
  DESK_MAIL,
  DESK_SETUP,
  DESK_SIGN_IN,
  DOCS_PAGE,
  ECHO_STACK,
  ECHOES,
  EDITION_PAPER,
  EMPTY_STATE,
  FOCUS,
  FOOTER,
  FOOTER_SCENE,
  HEADLINE,
  ICON,
  ILLUSTRATION,
  INDEX,
  LANDING_HERO,
  LANDING_SCENE,
  LANDING_SECTIONS,
  LEDGER,
  LIFE,
  MAIL_ANSWER,
  MARK,
  MASCOT_COLORS,
  MASCOT_WIDTH,
  MASTHEAD,
  MOSAIC,
  NEWSSTAND,
  NEWSSTAND_CAT,
  NOT_FOUND,
  PAGE_HERO,
  PHONE,
  RECORD,
  RELATED,
  RIPPLE,
  SEARCH,
  SOURCE_TILE,
  SOURCES,
  STAMP,
  STUB,
  SUBSCRIBE,
  SUBSCRIPTION_PREFS,
  SUMMARY,
  TEXT_PAGE,
  TIDE,
  TOPIC,
  WAVE_EDGE,
} from "./supplement.ts";
import {
  COLORS,
  type ColorToken,
  FAMILIES,
  RADII,
  type RadiusToken,
  RULES,
  type RuleToken,
  SHADOWS,
  SPACING,
  type SpaceToken,
  TYPE_STYLES,
  type TypeStyle,
} from "./tokens.gen.ts";

export {
  CJK_FONT_FILES,
  CJK_LANGUAGES,
  type CjkFontFile,
  type CjkLanguage,
  cjkFamilies,
  cjkFontFaceCss,
  FONT_FILES,
  type FontFile,
  fontFaceCss,
  HTML_LANG,
  isCjk,
  preloadedFonts,
} from "./fonts.ts";
export {
  ABOUT,
  BACK_ISSUES,
  BEAT_CARD,
  CHANGE_ROW,
  CJK,
  CLASSIFIED,
  CLIPPINGS,
  CLIPPINGS_SCREEN,
  CONSENT_BAR,
  CONTROL,
  DESK,
  DESK_MAIL,
  DESK_SETUP,
  DESK_SIGN_IN,
  DOCS_PAGE,
  ECHO_STACK,
  ECHOES,
  ECHOES_MORE,
  ECHOES_SHOWN,
  EDITION_PAPER,
  EMPTY_STATE,
  FOCUS,
  FOOTER,
  FOOTER_SCENE,
  HEADLINE,
  ICON,
  ILLUSTRATION,
  INDEX,
  INDEX_PHONE_ROWS,
  LANDING_HERO,
  LANDING_SCENE,
  LANDING_SECTIONS,
  LEDGER,
  LEDGER_ROWS,
  LIFE,
  MAIL_ANSWER,
  MARK,
  MASCOT_COLORS,
  MASCOT_WIDTH,
  MASTHEAD,
  MOSAIC,
  NEWSSTAND,
  NEWSSTAND_CAT,
  NEWSSTAND_PAPERS,
  NOT_FOUND,
  PAGE_HERO,
  PHONE,
  RECORD,
  RELATED,
  RIPPLE,
  SEARCH,
  SEARCH_ECHOES_FIRST,
  SHARE_CARD,
  SITE_CARD,
  SOURCE_TILE,
  SOURCES,
  STAMP,
  STUB,
  SUBSCRIBE,
  SUBSCRIPTION_PREFS,
  SUMMARY,
  TEXT_PAGE,
  THREE_COLUMNS_FROM,
  TIDE,
  TOPIC,
  TWO_COLUMNS_FROM,
  WAVE_EDGE,
} from "./supplement.ts";
export type {
  ColorToken,
  FontFamily,
  RadiusToken,
  RuleToken,
  ShadowToken,
  SpaceToken,
  TypeStyle,
} from "./tokens.gen.ts";

export type Theme = "light" | "dark";

/** A colour token's value in one theme. Not `color(`: `scripts/check-colors.ts` reads that as a CSS colour function. */
export function colorOf(name: ColorToken, theme: Theme): string {
  return COLORS[name][theme];
}

/** A spacing, radius or line-width token's value. */
export function size(name: SpaceToken | RadiusToken | RuleToken): string {
  const all: Readonly<Record<string, string>> = { ...SPACING, ...RADII, ...RULES };
  return all[name] as string;
}

/** One type style with its family resolved to the font stack. */
export interface TypeValues {
  family: string;
  size: string;
  lineHeight: number;
  weight: number;
  style: string;
  tracking: string;
}

export function typeStyle(name: TypeStyle): TypeValues {
  const s = TYPE_STYLES[name];
  return {
    family: FAMILIES[s.family],
    size: s.fontSize,
    lineHeight: s.lineHeight,
    weight: s.fontWeight,
    style: s.fontStyle ?? "normal",
    tracking: s.letterSpacing ?? "normal",
  };
}

const decl = (name: string, value: string | number) => `--${name}:${value};`;

/**
 * Each themed colour once, as `light-dark()`, which picks by the element's
 * `color-scheme`. A colour that is the same in both themes is written plain.
 */
function colorVars(): string {
  return Object.entries(COLORS)
    .map(([name, v]) =>
      decl(name, v.light === v.dark ? v.light : `light-dark(${v.light},${v.dark})`),
    )
    .join("");
}

/** `light-dark()` takes colours only, so each shadow keeps one value per theme block. */
function shadowVars(theme: Theme): string {
  return Object.entries(SHADOWS)
    .map(([name, v]) => decl(name, v[theme]))
    .join("");
}

const kebab = (name: string) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

function staticVars(): string {
  const out: string[] = [];
  for (const [name, stack] of Object.entries(FAMILIES)) out.push(decl(`font-${name}`, stack));
  for (const [name, s] of Object.entries(TYPE_STYLES)) {
    out.push(
      decl(`type-${name}-size`, s.fontSize),
      decl(`type-${name}-line`, s.lineHeight),
      decl(`type-${name}-weight`, s.fontWeight),
      decl(`type-${name}-style`, s.fontStyle ?? "normal"),
      decl(`type-${name}-tracking`, s.letterSpacing ?? "normal"),
    );
  }
  for (const group of [SPACING, RADII, RULES]) {
    for (const [name, value] of Object.entries(group)) out.push(decl(name, value));
  }
  // The values of `supplement.ts`, for the components' CSS files.
  for (const [name, v] of Object.entries(PHONE)) out.push(decl(`phone-${kebab(name)}`, v.value));
  for (const [name, v] of Object.entries(CONTROL)) out.push(decl(`control-${kebab(name)}`, v));
  for (const [name, v] of Object.entries(ICON)) out.push(decl(`icon-${kebab(name)}`, v));
  for (const [name, v] of Object.entries({ ...MASCOT_COLORS, ...MASCOT_WIDTH })) {
    out.push(decl(`mascot-${kebab(name)}`, v));
  }
  for (const [name, v] of Object.entries(MASTHEAD)) out.push(decl(`masthead-${kebab(name)}`, v));
  out.push(decl("ripple-cycle", RIPPLE.cycle));
  for (const [name, v] of Object.entries(ILLUSTRATION)) {
    out.push(decl(`illustration-${kebab(name)}`, v));
  }
  for (const [name, v] of Object.entries(CJK)) out.push(decl(`cjk-${kebab(name)}`, v));
  for (const [name, v] of Object.entries(SUBSCRIBE)) out.push(decl(`subscribe-${kebab(name)}`, v));
  for (const [name, v] of Object.entries(MAIL_ANSWER)) {
    out.push(decl(`mail-answer-${kebab(name)}`, v));
  }
  for (const [name, v] of Object.entries(CONSENT_BAR)) {
    out.push(decl(`consent-bar-${kebab(name)}`, v));
  }
  for (const [name, v] of Object.entries(SUBSCRIPTION_PREFS)) {
    out.push(decl(`subscription-prefs-${kebab(name)}`, v));
  }
  for (const [name, v] of Object.entries(TEXT_PAGE)) out.push(decl(`text-page-${kebab(name)}`, v));
  for (const [name, v] of Object.entries(DOCS_PAGE)) out.push(decl(`docs-page-${kebab(name)}`, v));
  for (const [name, v] of Object.entries(SOURCE_TILE)) {
    out.push(decl(`source-tile-${kebab(name)}`, v));
  }
  for (const [name, v] of Object.entries(SOURCES)) out.push(decl(`sources-${kebab(name)}`, v));
  for (const [name, v] of Object.entries(STAMP)) out.push(decl(`stamp-${kebab(name)}`, v));
  for (const [name, v] of Object.entries(STUB)) out.push(decl(`stub-${kebab(name)}`, v));
  for (const [name, v] of Object.entries(MARK)) out.push(decl(`mark-${kebab(name)}`, v));
  for (const [name, v] of Object.entries(ECHO_STACK)) {
    out.push(decl(`echo-stack-${kebab(name)}`, v));
  }
  for (const [name, v] of Object.entries(HEADLINE)) out.push(decl(`headline-${kebab(name)}`, v));
  for (const [name, v] of Object.entries(INDEX)) out.push(decl(`index-${kebab(name)}`, v));
  for (const [name, v] of Object.entries(MOSAIC)) out.push(decl(`mosaic-${kebab(name)}`, v));
  for (const [name, v] of Object.entries(CLASSIFIED)) {
    out.push(decl(`classified-${kebab(name)}`, v));
  }
  for (const [name, v] of Object.entries(FOOTER)) out.push(decl(`footer-${kebab(name)}`, v));
  for (const [name, v] of Object.entries(FOOTER_SCENE)) {
    out.push(decl(`footer-scene-${kebab(name)}`, v));
  }
  for (const [name, v] of Object.entries(FOCUS)) out.push(decl(`focus-${kebab(name)}`, v));
  for (const [name, v] of Object.entries(TIDE)) out.push(decl(`tide-${kebab(name)}`, v));
  for (const [name, v] of Object.entries(PAGE_HERO)) out.push(decl(`page-hero-${kebab(name)}`, v));
  for (const [name, v] of Object.entries(LANDING_HERO)) {
    out.push(decl(`landing-hero-${kebab(name)}`, v));
  }
  for (const [name, v] of Object.entries(LANDING_SCENE)) {
    out.push(decl(`landing-scene-${kebab(name)}`, v));
  }
  for (const [name, v] of Object.entries(WAVE_EDGE)) out.push(decl(`wave-edge-${kebab(name)}`, v));
  for (const [name, v] of Object.entries(BEAT_CARD)) out.push(decl(`beat-card-${kebab(name)}`, v));
  for (const [name, v] of Object.entries(LANDING_SECTIONS)) {
    out.push(decl(`landing-sections-${kebab(name)}`, v));
  }
  for (const [name, v] of Object.entries(TOPIC)) out.push(decl(`topic-${kebab(name)}`, v));
  for (const [name, v] of Object.entries(LIFE)) out.push(decl(`life-${kebab(name)}`, v));
  for (const [name, v] of Object.entries(SUMMARY)) out.push(decl(`summary-${kebab(name)}`, v));
  for (const [name, v] of Object.entries(RECORD)) out.push(decl(`record-${kebab(name)}`, v));
  for (const [name, v] of Object.entries(LEDGER)) out.push(decl(`ledger-${kebab(name)}`, v));
  for (const [name, v] of Object.entries(ECHOES)) out.push(decl(`echoes-${kebab(name)}`, v));
  for (const [name, v] of Object.entries(CHANGE_ROW))
    out.push(decl(`change-row-${kebab(name)}`, v));
  for (const [name, v] of Object.entries(CLIPPINGS)) out.push(decl(`clippings-${kebab(name)}`, v));
  for (const [name, v] of Object.entries(RELATED)) out.push(decl(`related-${kebab(name)}`, v));
  for (const [name, v] of Object.entries(SEARCH)) out.push(decl(`search-${kebab(name)}`, v));
  for (const [name, v] of Object.entries(EMPTY_STATE)) {
    out.push(decl(`empty-state-${kebab(name)}`, v));
  }
  for (const [name, v] of Object.entries(EDITION_PAPER)) {
    out.push(decl(`edition-paper-${kebab(name)}`, v));
  }
  for (const [name, v] of Object.entries(NEWSSTAND)) out.push(decl(`newsstand-${kebab(name)}`, v));
  for (const [name, v] of Object.entries(NEWSSTAND_CAT)) {
    if (typeof v === "string") out.push(decl(`newsstand-cat-${kebab(name)}`, v));
  }
  for (const [name, v] of Object.entries(NOT_FOUND)) out.push(decl(`not-found-${kebab(name)}`, v));
  for (const [name, v] of Object.entries(BACK_ISSUES)) {
    out.push(decl(`back-issues-${kebab(name)}`, v));
  }
  for (const [name, v] of Object.entries(DESK)) out.push(decl(`desk-${kebab(name)}`, v));
  for (const [name, v] of Object.entries(DESK_MAIL)) out.push(decl(`desk-mail-${kebab(name)}`, v));
  for (const [name, v] of Object.entries(DESK_SIGN_IN)) {
    out.push(decl(`desk-sign-in-${kebab(name)}`, v));
  }
  for (const [name, v] of Object.entries(DESK_SETUP)) {
    out.push(decl(`desk-setup-${kebab(name)}`, v));
  }
  for (const [name, v] of Object.entries(ABOUT)) out.push(decl(`about-${kebab(name)}`, v));
  return out.join("");
}

/**
 * CSS variables for every token, one block per line. The page takes the
 * system's theme (`color-scheme: light dark`) unless `<html data-theme>`
 * picks one. The shadows have three blocks: the root (light), dark from
 * the system, dark by choice. A Chinese or Japanese page (`<html lang>`, not
 * an element's own `lang`, so an echo title in Chinese on the English page
 * names no Noto font) takes its language's two families (#147).
 */
export function tokensCss(): string {
  return [
    `:root{${staticVars()}color-scheme:light dark;${colorVars()}${shadowVars("light")}}`,
    `:root[data-theme="light"]{color-scheme:light}`,
    `@media (prefers-color-scheme: dark){:root:not([data-theme="light"]){${shadowVars("dark")}}}`,
    `:root[data-theme="dark"]{color-scheme:dark;${shadowVars("dark")}}`,
    ...CJK_LANGUAGES.map((lang) => {
      const f = cjkFamilies(lang);
      return `:root:lang(${lang}){${decl("font-display", f.display)}${decl("font-body", f.body)}}`;
    }),
  ].join("\n");
}

/** `.type-<name>` sets one type style from the scale: family, size, line, weight, style, tracking. */
export function typeClassesCss(): string {
  return Object.entries(TYPE_STYLES)
    .map(
      ([name, s]) =>
        `.type-${name}{font-family:var(--font-${s.family});font-size:var(--type-${name}-size);` +
        `line-height:var(--type-${name}-line);font-weight:var(--type-${name}-weight);` +
        `font-style:var(--type-${name}-style);letter-spacing:var(--type-${name}-tracking)}`,
    )
    .join("\n");
}
