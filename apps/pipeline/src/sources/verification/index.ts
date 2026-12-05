/**
 * Every verification adapter, by source id. Kept apart from `ADAPTERS`
 * (`adapters/index.ts`), which lists the fetch groups that yield echoes.
 * The review step (#79) asks each of them, in this order.
 */
import type { VerificationAdapter } from "../verification.ts";
import { newsSearch } from "./news-search.ts";
import { wikipediaPageviews } from "./wikipedia-pageviews.ts";

const ALL: readonly VerificationAdapter[] = [newsSearch, wikipediaPageviews];

export const VERIFICATION_ADAPTERS: Readonly<Record<string, VerificationAdapter>> =
  Object.fromEntries(ALL.map((a) => [a.sourceId, a]));
