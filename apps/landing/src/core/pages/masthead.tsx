/** @jsxImportSource preact */
/**
 * The landing page's masthead (ADR 0026, sections 6 to 8; #484, #534): the
 * compact `Masthead` in a `<header class="page">` that each page puts
 * outside its `<main>`, so the skip link skips it. Its first four links go
 * to the front page's sections: as bare anchors on the front page itself,
 * and as the front page's address with the anchor on any other page (the
 * 404 page). The fifth goes to the docs site in the page's language (owner,
 * 2026-12-13), the address the footer's "Docs" link has. The tools are the language menu, each language's front page, and
 * the theme switch.
 */
import { LANGUAGE_TAGS, type Language } from "@bd/contracts";
import { LanguageMenu, Masthead } from "@bd/ui/patterns";
import { ThemeSwitch } from "@bd/ui/primitives";
import type { VNode } from "preact";
import { LANGUAGES, pathIn } from "../languages.ts";
import { docsIn } from "../links.ts";
import { LANGUAGE_NAMES, LOCAL_NAMES, type StringKey, translator } from "../strings/index.ts";

/** The product's name, the wordmark, in every language. */
export const NAME = "Breaker Delta";

/** The page's sections, in the masthead's order, by their anchors (the boards'). */
export const SECTIONS = [
  { anchor: "#beats", label: "landing.nav.beats" },
  { anchor: "#how", label: "landing.nav.how" },
  { anchor: "#record", label: "nav.record" },
  { anchor: "#run", label: "landing.nav.run" },
] as const satisfies readonly { anchor: string; label: StringKey }[];

export interface MastheadOptions {
  /** True on the front page, whose sections the links name: bare anchors. */
  front?: boolean;
}

export function landingMasthead(lang: Language, options: MastheadOptions = {}): VNode {
  const t = translator(lang);
  const local = LOCAL_NAMES[lang];
  const home = pathIn("/", lang);
  const base = options.front === true ? "" : home;
  return (
    <header class="page">
      <Masthead
        compact
        home={home}
        name={NAME}
        {...(local === undefined ? {} : { localName: local })}
        navLabel={t("nav.label")}
        sectionsLabel={t("nav.sections")}
        links={[
          ...SECTIONS.map((s) => ({ href: base + s.anchor, label: t(s.label) })),
          { href: docsIn(lang), label: t("footer.docs") },
        ]}
        tools={
          <>
            <LanguageMenu
              label={t("language.menu", { language: LANGUAGE_NAMES[lang] })}
              links={LANGUAGES.map((l) => ({
                href: pathIn("/", l),
                lang: LANGUAGE_TAGS[l],
                name: LANGUAGE_NAMES[l],
                current: l === lang,
              }))}
            />
            <ThemeSwitch toDark={t("theme.toDark")} toLight={t("theme.toLight")} />
          </>
        }
      />
    </header>
  );
}
