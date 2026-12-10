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

/** The beat's front page in `lang`. */
export const beatFront = (origin: string, lang: Language): string => origin + pathIn("/", lang);
