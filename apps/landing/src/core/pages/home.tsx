/** @jsxImportSource preact */
/**
 * The landing page's front page in one language (ADR 0026, #484): the
 * compact masthead in a `<header>` outside `<main>`, so the skip link skips
 * it, then the first screen (`LandingHero`) as the first thing in `<main>`,
 * then the beat directory (#485): each live beat, the first with its live
 * figures and top waves from its board, or without them when the board did
 * not answer (ADR 0026, section 4); then how a wave forms, the track record
 * and running your own (#486), each a band at the masthead's anchor; then
 * the footer (#487), with the subscribe form's answer when the page answers
 * a post of it.
 */
import type { Edition, Language, RankRow } from "@bd/contracts";
import {
  Band,
  type BeatCardProps,
  type BeatCardWave,
  BeatDirectory,
  type BeatTileProps,
  LandingCall,
  LandingHero,
  LanguageMenu,
  Masthead,
  WaveSteps,
} from "@bd/ui/patterns";
import { ThemeSwitch } from "@bd/ui/primitives";
import { Document, MAIN_ID } from "@bd/ui/runtime";
import type { VNode } from "preact";
import type { Beat } from "../beats.ts";
import { LANGUAGES, pathIn } from "../languages.ts";
import { beatFront, beatPath, RECORD_PATH, REPOSITORY, RUN_COMMAND } from "../links.ts";
import type { LiveBeat } from "../routes.ts";
import {
  LANGUAGE_NAMES,
  LOCAL_NAMES,
  type StringKey,
  type Translate,
  translator,
} from "../strings/index.ts";
import type { SignupResult } from "../subscribe.ts";
import { landingFooter } from "./footer.tsx";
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
  /** Every live beat with its board, in the list's order; the first is `beat`. */
  live: readonly LiveBeat[];
  /** Every beat in the list, for the footer's form. */
  beats: readonly Beat[];
  /** The answer to the footer form's post this page answers. */
  result?: SignupResult;
  /** Now (epoch ms). */
  now: number;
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
          primary={{
            href: beatFront(beat.origin, lang),
            label: t("landing.cta.beat", { beat: beat.name[lang] }),
          }}
          secondary={{ href: "#how", label: t("landing.cta.how") }}
          pictureLabel={t("landing.art.lighthouse")}
          gullLabel={t("landing.art.breaker")}
        />
        <Band
          id="beats"
          anchor="beats"
          name={t("landing.beats.title")}
          note={t("landing.beats.text")}
        >
          <BeatDirectory
            card={beatCard(ctx.live[0] ?? { beat, board: null }, lang, t)}
            tiles={[
              ...ctx.live.slice(1).map(({ beat: other }) => beatTile(other, lang, t)),
              {
                name: t("landing.own.title"),
                line: t("landing.own.text"),
                link: { href: REPOSITORY, label: t("landing.own.link") },
                own: true,
              },
            ]}
          />
        </Band>
        <Band id="how" anchor="how" name={t("landing.cta.how")} note={t("landing.how.lede")}>
          <WaveSteps
            steps={[
              { title: t("landing.how.echo"), text: t("landing.how.echo.text") },
              { title: t("landing.how.wave"), text: t("landing.how.wave.text") },
              { title: t("landing.how.verdict"), text: t("landing.how.verdict.text") },
            ]}
            held={t("landing.how.held")}
            missed={t("landing.how.missed")}
          />
        </Band>
        <Band
          id="record"
          anchor="record"
          name={t("landing.record.title")}
          note={t("landing.record.lede")}
        >
          <LandingCall
            statement={t("landing.record.kicker")}
            text={t("landing.record.text")}
            link={{
              href: beatPath(beat.origin, RECORD_PATH, lang),
              label: t("landing.record.link"),
            }}
          />
        </Band>
        <Band id="run" anchor="run" name={t("landing.run.title")} note={t("landing.run.lede")}>
          <LandingCall
            text={t("landing.run.text")}
            command={RUN_COMMAND}
            commandLabel={t("landing.run.command")}
            link={{ href: REPOSITORY, label: t("landing.run.link") }}
          />
        </Band>
      </main>
      {landingFooter({
        lang,
        beat,
        beats: ctx.beats,
        now: ctx.now,
        ...(ctx.result === undefined ? {} : { result: ctx.result }),
      })}
    </Document>
  );
}

/** The model headline in `lang` when there is one, else the source's own, in its language (the site's `headline`). */
function waveHeadline(row: RankRow, lang: Language): BeatCardWave {
  const own = row.headlines.find((h) => h.lang === lang);
  if (own !== undefined) return { headline: own.text };
  const source = row.sourceHeadline;
  return source.lang === "und"
    ? { headline: source.text }
    : { headline: source.text, lang: source.lang };
}

/**
 * The first live beat's big card. Its figures (waves up, new today, the
 * tallest wave's height, shown whole and ungrouped as on the site's
 * ranking) and its top
 * three waves come from the board; with no board, neither is drawn, and
 * with no wave up, the tallest figure and the waves are left out.
 */
export function beatCard(live: LiveBeat, lang: Language, t: Translate): BeatCardProps {
  const { beat, board } = live;
  const card: BeatCardProps = {
    name: beat.name[lang],
    line: beat.line[lang],
    live: t("landing.beat.live"),
    href: beatFront(beat.origin, lang),
    open: t("landing.beat.open"),
    host: new URL(beat.origin).host,
    catLabel: t("landing.art.delta"),
  };
  return board === null ? card : { ...card, ...fromBoard(board, beat, lang, t) };
}

function fromBoard(
  board: Edition,
  beat: Beat,
  lang: Language,
  t: Translate,
): Pick<BeatCardProps, "figures"> & Partial<Pick<BeatCardProps, "board">> {
  const number = new Intl.NumberFormat(lang, { maximumFractionDigits: 0 });
  // Heights whole and ungrouped, as the site's ranking shows them.
  const height = (h: number) => String(Math.round(h));
  const figures = [
    { value: number.format(board.waveCount), label: t("landing.beat.waves") },
    { value: number.format(board.formedToday), label: t("landing.beat.formed") },
  ];
  const top = board.ranking.slice(0, 3);
  const tallest = top[0];
  if (tallest === undefined) return { figures };
  return {
    figures: [
      ...figures,
      { value: height(tallest.height), label: t("landing.beat.tallest"), accent: true },
    ],
    board: {
      kicker: t("headline.kicker.tallest"),
      waves: top.map((row, i) =>
        i === 0
          ? waveHeadline(row, lang)
          : { ...waveHeadline(row, lang), height: height(row.height) },
      ),
      front: { href: beatFront(beat.origin, lang), label: t("landing.beat.front") },
    },
  };
}

/** Another live beat's small card. */
function beatTile(beat: Beat, lang: Language, t: Translate): BeatTileProps {
  return {
    name: beat.name[lang],
    line: beat.line[lang],
    live: t("landing.beat.live"),
    link: { href: beatFront(beat.origin, lang), label: t("landing.beat.open") },
  };
}
