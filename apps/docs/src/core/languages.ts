/**
 * The docs' languages (ADR 0028, section 4), by the landing page's rule
 * (`apps/landing/src/core/languages.ts`, ADR 0026 section 6): English at
 * the bare path, Chinese and Japanese under a prefix, and the default
 * language's prefix redirected to the bare path.
 */
import { LANGUAGE_TAGS, type Language, LanguageSchema } from "@bd/contracts";
import { DEFAULT_LANGUAGE } from "./content.ts";

export { DEFAULT_LANGUAGE };

/** Traditional Chinese joins with its pages (ADR 0032, section 6). */
export const LANGUAGES: readonly Language[] = LanguageSchema.options.filter((l) => l !== "zh-Hant");

export type Located =
  | { kind: "page"; lang: Language; path: string }
  | { kind: "redirect"; location: string };

/** A language's URL prefix: its tag in lower case, `zh-hans` for `zh` (ADR 0032). */
export const prefixOf = (lang: Language): string => LANGUAGE_TAGS[lang].toLowerCase();

/** Prefixes a language had before: `/zh/…` moved to `/zh-hans/…` (ADR 0032). */
const MOVED: Readonly<Record<string, Language>> = { zh: "zh" };

const PREFIX = new RegExp(
  `^/(${[...LANGUAGES.map(prefixOf), ...Object.keys(MOVED)].join("|")})(/.*)?$`,
);

/** The language of `pathname` and its path without the language. */
export function locate(pathname: string): Located {
  const m = PREFIX.exec(pathname);
  if (m === null) return { kind: "page", lang: DEFAULT_LANGUAGE, path: pathname };
  const prefix = m[1] ?? "";
  const lang = LANGUAGES.find((l) => prefixOf(l) === prefix) ?? (MOVED[prefix] as Language);
  const path = m[2] ?? "/";
  if (prefixOf(lang) !== prefix)
    return { kind: "redirect", location: pathIn(sitePath(path), lang) };
  if (lang === DEFAULT_LANGUAGE) return { kind: "redirect", location: sitePath(path) };
  // `/zh-hans` is the Chinese front page's address without its slash.
  if (m[2] === undefined) return { kind: "redirect", location: `/${prefix}/` };
  return { kind: "page", lang, path };
}

/**
 * `path` as a path on this site: one leading `/`. `/en//evil.example` must
 * not redirect to `//evil.example`, which a browser reads as another host
 * (the landing page's `sitePath`).
 */
export function sitePath(path: string): string {
  return `/${path.replace(/^[/\\]+/, "")}`;
}

/** The path of the page at `path` (without a language) in `lang`. */
export function pathIn(path: string, lang: Language): string {
  if (lang === DEFAULT_LANGUAGE) return path;
  return path === "/" ? `/${prefixOf(lang)}/` : `/${prefixOf(lang)}${path}`;
}

/** The page at `path` in every language, and `x-default` (the bare path), on `origin`. */
export function alternates(path: string, origin: string): { hreflang: string; href: string }[] {
  return [
    ...LANGUAGES.map((lang) => ({
      hreflang: LANGUAGE_TAGS[lang],
      href: origin + pathIn(path, lang),
    })),
    { hreflang: "x-default" as const, href: origin + path },
  ];
}
