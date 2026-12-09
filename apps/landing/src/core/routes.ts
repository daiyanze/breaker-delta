/**
 * The landing page's routes (ADR 0026): a table of `URLPattern`s, as the
 * site's (`apps/web/src/core/routes.ts`). A route returns a Preact document.
 */
import type { VNode } from "preact";
import { homePage } from "./pages/home.tsx";

export interface Route {
  pattern: URLPattern;
  handle: () => VNode;
}

export const ROUTES: readonly Route[] = [
  { pattern: new URLPattern({ pathname: "/" }), handle: homePage },
];

/** The first route whose pattern matches `url`, or null. */
export function match(url: URL): Route | null {
  return ROUTES.find((route) => route.pattern.test(url)) ?? null;
}
