/** @jsxImportSource preact */
/**
 * The landing page's front page in one language (ADR 0026, #484): the
 * compact masthead in a `<header>` outside `<main>`, so the skip link skips
 * it, then the first screen (`LandingHero`) as the first thing in `<main>`.
 * The sections under it come with #485 to #487; until then the masthead's
 * links point at the anchors they will have.
 */
import type { Language } from "@bd/contracts";
import { LandingHero, LanguageMenu, Masthead } from "@bd/ui/patterns";
import { ThemeSwitch } from "@bd/ui/primitives";
import { Document, MAIN_ID } from "@bd/ui/runtime";
import type { VNode } from "preact";
import type { Beat } from "../beats.ts";
import { LANGUAGES, pathIn } from "../languages.ts";
import { LANGUAGE_NAMES, LOCAL_NAMES, type StringKey, translator } from "../strings/index.ts";
import { landingHead } from "./head.tsx";

/** The product's name, the wordmark, in every language. */
export const NAME = "Breaker Delta";

/** The page's sections, in the masthead's order, by their anchors (the boards'). */
export const SECTIONS = [
  { anchor: "#beats", label: "landing.nav.beats" },
  { anchor: "#how", label: "landing.nav.how" },
  { anchor: "#record", label: "nav.record" },
  { anchor: "#run", label: "footer.own.short" },
] as const satisfies readonly { anchor: string; label: StringKey }[];

export interface HomeContext {
  lang: Language;
  /** The request's origin, for canonical and alternate addresses. */
  origin: string;
  /** The beat the first screen opens: the first live one (`liveBeats`). */
  beat: Beat;
}

export function homePage(ctx: HomeContext): VNode {
  const { lang, beat } = ctx;
  const t = translator(lang);
  const local = LOCAL_NAMES[lang];
  const tools = (
    <>
      <LanguageMenu
        label={t("language.menu", { language: LANGUAGE_NAMES[lang] })}
        links={LANGUAGES.map((l) => ({
          href: pathIn("/", l),
          lang: l,
          name: LANGUAGE_NAMES[l],
          current: l === lang,
        }))}
      />
      <ThemeSwitch toDark={t("theme.toDark")} toLight={t("theme.toLight")} />
    </>
  );
  return (
    <Document
      lang={lang}
      title={t("landing.title")}
      skip={t("skip.main")}
      head={landingHead("/", lang, ctx.origin)}
    >
      <header class="page">
        <Masthead
          compact
          home={pathIn("/", lang)}
          name={NAME}
          {...(local === undefined ? {} : { localName: local })}
          navLabel={t("nav.label")}
          sectionsLabel={t("nav.sections")}
          links={SECTIONS.map((s) => ({ href: s.anchor, label: t(s.label) }))}
          tools={tools}
        />
      </header>
      <main class="page" id={MAIN_ID} tabindex={-1}>
        <LandingHero
          tagline={t("landing.tagline")}
          title={t("landing.headline")}
          intro={t("landing.intro")}
          primary={{ href: beat.origin, label: t("landing.cta.beat", { beat: beat.name[lang] }) }}
          secondary={{ href: "#how", label: t("landing.cta.how") }}
          pictureLabel={t("landing.art.lighthouse")}
          gullLabel={t("landing.art.breaker")}
        />
      </main>
    </Document>
  );
}
