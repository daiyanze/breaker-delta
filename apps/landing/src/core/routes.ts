/**
 * The landing page's routes (ADR 0026): a table of `URLPattern`s on the path
 * without its language (`languages.ts`), as the site's
 * (`apps/web/src/core/routes.ts`). A route returns a Preact document.
 */
import type { Language } from "@bd/contracts";
import type { VNode } from "preact";
import type { Beat } from "./beats.ts";
import { homePage } from "./pages/home.tsx";

export interface RouteContext {
  lang: Language;
  /** The request's origin, for canonical and alternate addresses. */
  origin: string;
  /** The beat the page opens: the first live one. */
  beat: Beat;
}

export interface Route {
  pattern: URLPattern;
  handle: (ctx: RouteContext) => VNode;
}

export const ROUTES: readonly Route[] = [
  { pattern: new URLPattern({ pathname: "/" }), handle: (ctx) => homePage(ctx) },
];

/** The first route whose pattern matches `path` (without a language), or null. */
export function match(path: string): Route | null {
  return ROUTES.find((route) => route.pattern.test({ pathname: path })) ?? null;
}
