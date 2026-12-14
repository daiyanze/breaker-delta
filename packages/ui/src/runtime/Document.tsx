/** @jsxImportSource preact */
/**
 * The whole HTML document every page is (ADR 0020, sections 1 and 3): the
 * head with the design system, then the page's content. HTML text is
 * produced in one place, `renderDocument`, so escaping is the renderer's,
 * not the caller's: a page passes plain strings and never builds markup.
 */
import type { ComponentChildren, VNode } from "preact";
import { renderToString } from "preact-render-to-string";
import { type CjkLanguage, HTML_LANG, isCjk, preloadedFonts, type Theme } from "../tokens/index.ts";
import { THEME_SCRIPT } from "./theme.ts";

/** Where both adapters serve the client files and the fonts (ADR 0020, section 11). */
export const CLIENT = {
  css: "/client/ui.css",
  loader: "/client/loader.js",
  fonts: "/fonts",
} as const;

/**
 * The id every page gives its `<main>`, with `tabindex="-1"` so the skip
 * link's target takes focus (#377).
 */
export const MAIN_ID = "main";

/** A Chinese or Japanese page's font faces (#147), from `@bd/ui/build`. */
export const cjkFontsHref = (lang: CjkLanguage): string => `/client/fonts-${lang}.css`;

export interface DocumentProps {
  lang: string;
  title: string;
  /** Sets `<html data-theme>`; without it the page follows the system. */
  theme?: Theme;
  /** More of the `<head>`, after the stylesheet: icons, robots. */
  head?: ComponentChildren;
  /** Structured data about the page (schema.org), written as JSON-LD by `jsonLd` (#71). */
  data?: JsonLd;
  /**
   * The skip link's label in the page's language (#377): the first thing
   * Tab reaches, it moves focus to the page's `<main id="main">`. Every
   * site page passes it; a component test or catalog state has no `<main>`
   * and leaves it out.
   */
  skip?: string;
  children: ComponentChildren;
}

/** A JSON value: what JSON-LD holds. */
export type JsonValue =
  | string
  | number
  | boolean
  | null
  | readonly JsonValue[]
  | { readonly [key: string]: JsonValue };

/** A JSON-LD document: one object. */
export type JsonLd = { readonly [key: string]: JsonValue };

/**
 * `data` as the text of a `<script type="application/ld+json">` (#71; ADR
 * 0020, section 2, amended by the owner's decision of 2026-12-05). The
 * text is JSON with `<`, `>`, `&`, U+2028 and U+2029 written as `\uXXXX`
 * escapes, so no page data can close the script or start markup in it,
 * and a JSON reader reads back the same values. The renderer cannot write
 * this text: it would escape the quotes as HTML, which JSON does not read.
 */
export function jsonLd(data: JsonLd): string {
  return JSON.stringify(data).replace(
    /[<>&\u2028\u2029]/g,
    (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`,
  );
}

/**
 * The constant script that applies a stored theme before first paint, a
 * preload for each font the first line uses (`preloadedFonts`), so it is ready before the
 * short block period ends (the faces are `font-display: optional`), the
 * stylesheet, and the island loader (a module, so it runs after parsing).
 * The theme script and the page's JSON-LD are the two uses of
 * `dangerouslySetInnerHTML` (ADR 0020, section 2): the theme script is a
 * constant, and the JSON-LD is page data only through `jsonLd`.
 * The body opens with the skip link (#377), hidden until it has focus.
 */
export function Document(props: DocumentProps): VNode {
  return (
    <html
      lang={HTML_LANG[props.lang] ?? props.lang}
      {...(props.theme === undefined ? {} : { "data-theme": props.theme })}
    >
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{props.title}</title>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        {preloadedFonts(props.lang).map((f) => (
          <link
            key={f.file}
            rel="preload"
            href={`${CLIENT.fonts}/${f.file}`}
            as="font"
            type="font/woff2"
            crossorigin="anonymous"
          />
        ))}
        <link rel="stylesheet" href={CLIENT.css} />
        {isCjk(props.lang) ? <link rel="stylesheet" href={cjkFontsHref(props.lang)} /> : null}
        <script type="module" src={CLIENT.loader} />
        {props.head}
        {props.data === undefined ? null : (
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: jsonLd(props.data) }}
          />
        )}
      </head>
      <body>
        {props.skip === undefined ? null : (
          <a class="skip-link" href={`#${MAIN_ID}`}>
            {props.skip}
          </a>
        )}
        {props.children}
      </body>
    </html>
  );
}

/** The document as HTML text, with its doctype. The only place HTML text is made. */
export function renderDocument(document: VNode): string {
  return `<!doctype html>${renderToString(document)}`;
}
