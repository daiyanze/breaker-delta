/**
 * The landing page's routes (ADR 0026): a table of `URLPattern`s on the path
 * without its language (`languages.ts`), as the site's
 * (`apps/web/src/core/routes.ts`). A route returns a Preact document.
 */
import type { Edition, Language } from "@bd/contracts";
import type { VNode } from "preact";
import type { Beat } from "./beats.ts";
import { homePage } from "./pages/home.tsx";
import type { SignupResult } from "./subscribe.ts";

export interface RouteContext {
  lang: Language;
  /** The request's origin: the page is indexed only at the official one (`LANDING`). */
  origin: string;
  /** The beat the page opens: the first live one. */
  beat: Beat;
  /** Every live beat, in the list's order, with its board (`null` when it did not answer). */
  live: readonly LiveBeat[];
  /** Every beat in the list, for the footer's form (`mailBeats`). */
  beats: readonly Beat[];
  /** The answer to the footer form's post this page answers. */
  result?: SignupResult;
  /** Now (epoch ms): the copyright year and the form's render time. */
  now: number;
}

export interface LiveBeat {
  beat: Beat;
  board: Edition | null;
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
