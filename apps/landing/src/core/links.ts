/**
 * Where the landing page links outside itself (ADR 0026): the repository,
 * and a beat's front page in the page's language. A beat is a Breaker Delta
 * site whose languages use the same paths as this page's (`/`, `/zh-hans/`,
 * `/ja/`; `apps/web/src/core/languages.ts`).
 */
import type { Language } from "@bd/contracts";
import { pathIn } from "./languages.ts";

/** The repository: the "your own beat" card, and the footer's GitHub link (#487). */
export const REPOSITORY = "https://github.com/daiyanze/breakerdelta";

/** The page at `path` on the beat, in `lang`. */
export const beatPath = (origin: string, path: string, lang: Language): string =>
  origin + pathIn(path, lang);

/**
 * The docs site (ADR 0028; #564), the footer's "Docs" link. The landing page
 * is the official root domain's, not an instance, so it has no settings
 * table; a beat links to the docs through its `docsUrl` setting. The address
 * is `docs.breakerdelta.com` (owner, 2026-12-13); ADR 0028 names
 * `doc.breakerdelta.com` and treats `docs.` as the old site that redirects
 * to it.
 */
export const DOCS = "https://docs.breakerdelta.com";

/**
 * The landing page's own address (#647): the official root domain. Search
 * engines index the page there only; at any other address (`workers.dev`,
 * a preview, local) it is `noindex`, and its canonical link and
 * alternates name the page here. A constant for the same reason as `DOCS`.
 */
export const LANDING = "https://breakerdelta.com";

/**
 * The project's account on X (owner, 2026-12-19), the footer's "Follow"
 * column. A constant for the same reason as `DOCS`; a beat names its own
 * through its `socialX` setting.
 */
export const X_ACCOUNT = "https://x.com/daiyanze";

/** The docs' first page in `lang`: the docs use the same language paths as this page. */
export const docsIn = (lang: Language): string => DOCS + pathIn("/", lang);

/** The beat's front page in `lang`. */
export const beatFront = (origin: string, lang: Language): string => beatPath(origin, "/", lang);

/** How to run Breaker Delta locally (the README's first command, `bun run local`). */
export const RUN_COMMAND = "bun install && bun run local";
