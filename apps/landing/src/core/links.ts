/**
 * Where the landing page links outside itself (ADR 0026): the repository,
 * and a beat's front page in the page's language. A beat is a Breaker Delta
 * site whose languages use the same paths as this page's (`/`, `/zh/`,
 * `/ja/`; `apps/web/src/core/languages.ts`).
 */
import type { Language } from "@bd/contracts";
import { pathIn } from "./languages.ts";

/** The repository: the "your own beat" card, and the footer's GitHub link (#487). */
export const REPOSITORY = "https://github.com/daiyanze/breaker-delta";

/** The page at `path` on the beat, in `lang`. */
export const beatPath = (origin: string, path: string, lang: Language): string =>
  origin + pathIn(path, lang);

/** The beat's front page in `lang`. */
export const beatFront = (origin: string, lang: Language): string => beatPath(origin, "/", lang);

/** The beat's track record (`apps/web/src/core/pages/verdicts.tsx`, `TRACK_RECORD_PATH`). */
export const RECORD_PATH = "/record";

/** How to run Breaker Delta locally (the README's first command, `bun run local`). */
export const RUN_COMMAND = "bun install && bun run local";
