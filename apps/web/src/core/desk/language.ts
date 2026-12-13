/**
 * The desk's language (#139): English, Chinese (Simplified or Traditional,
 * ADR 0032) or Japanese, switched in the page and remembered, unlike the
 * public site's one page per language (DeskTabs README: "管理端在页面内切换英文、中文、日文，记住选择"). The
 * choice is a cookie on the desk's paths, set when the top bar's switch
 * posts; without one the browser's languages decide, as before.
 */
import type { Language } from "@bd/contracts";
import { type Languages, preferredLanguage } from "../languages.ts";
import { cookie, deskCookie } from "./session.ts";

/** Every language, whichever the site publishes. */
export const DESK_LANGUAGES: Languages = {
  languages: ["en", "zh", "zh-Hant", "ja"],
  defaultLanguage: "en",
};

export const LANGUAGE_COOKIE = "bd_desk_lang";

/** How long the choice is kept: a year. */
const KEEP_SECONDS = 365 * 24 * 60 * 60;

/** A language the desk has, or null. */
export function deskLanguageOf(value: unknown): Language | null {
  return DESK_LANGUAGES.languages.find((l) => l === value) ?? null;
}

/** The language a desk page is drawn in: the remembered choice, else the browser's. */
export function deskLanguage(request: Request): Language {
  return (
    deskLanguageOf(cookie(request, LANGUAGE_COOKIE)) ??
    preferredLanguage(request.headers.get("accept-language"), DESK_LANGUAGES)
  );
}

/** The Set-Cookie header that remembers `lang` for the desk. */
export function languageCookie(lang: Language, request: Request, url: URL): string {
  return deskCookie(LANGUAGE_COOKIE, lang, request, url, KEEP_SECONDS);
}
