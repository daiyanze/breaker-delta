/** @jsxImportSource preact */
/**
 * The about page, `/about` (#132, boards 09 and 10): what an echo, a wave
 * and a verdict are, how wave height is made, what counts as an
 * independent source, who does what (the only place the site shows what a
 * model wrote beside what code decided; the topic page links here), how to
 * run your own, and how to take the data. The footer links to `#height`,
 * `#own` and `#open`, the topic page to `#who`.
 *
 * The page reads `siteMeta()` and `edition()` (for the date strip) and
 * nothing else. The numbers in its sentences are the site's where the read
 * contracts carry them (`reviewWindowDays`, `runIntervalMinutes`, the
 * site's name). The half-life, the wave threshold and the quiet days are
 * settings the read contracts do not carry, so the page states their
 * defaults from `SettingsSchema` (agent's choice, #132): the boards' 48
 * hours and "a second source" are sample text, and the owner set 24 hours
 * and three sources (`docs/settings.md`).
 *
 * Links go only where something exists: the sources page; the Atom feed
 * in the page's language (`FEED_PATH`); the repository's setup notes
 * (`REPOSITORY#two-ways-to-run`) for both ways to run it; and, for the
 * JSON API and the open data export, which are planned, their issues
 * (#68, #85). The command is the one the repository's README gives. "Daily email" is shown
 * only when the site sends mail, as text: its form is the footer's.
 */
import { SettingsSchema, type SiteMeta } from "@bd/contracts";
import {
  AboutComic,
  DataLinks,
  IndependentSources,
  PageHero,
  RunYourOwn,
  WaveHeight,
  WhoDoesWhat,
} from "@bd/ui/patterns";
import { Document, MAIN_ID } from "@bd/ui/runtime";
import type { VNode } from "preact";
import { FEED_PATH } from "../files.ts";
import { pathIn } from "../languages.ts";
import type { RouteContext } from "../routes.ts";
import { type Translate, translator } from "../strings/index.ts";
import { REPOSITORY, siteFooter } from "./footer.tsx";
import { pageLanguages } from "./head.tsx";
import { pageMasthead } from "./masthead.tsx";
import { SOURCES_PATH } from "./sources.tsx";
import { pageStrip } from "./strip.tsx";

export const ABOUT_PATH = "/about";

/** The settings the page names that the read contracts do not carry: their defaults. */
const DEFAULTS = {
  halfLifeHours: SettingsSchema.shape.halfLifeHours.parse(undefined),
  waveThreshold: SettingsSchema.shape.waveThreshold.parse(undefined),
  calmAfterDays: SettingsSchema.shape.calmAfterDays.parse(undefined),
};

/** The command that starts a copy on your machine: the README's "Two ways to run". */
const LOCAL_COMMAND = "bun install && bun run local";
/** The README's section on the two ways to run, which points at both guides. */
const GUIDES = `${REPOSITORY}#two-ways-to-run`;

/** How often the site reads its sources, as the hero's sentence says it. */
function every(minutes: number, t: Translate): string {
  return minutes === 60 ? t("about.every.hour") : t("about.every.minutes", { minutes });
}

function aboutMain(meta: SiteMeta, ctx: RouteContext, t: Translate): VNode {
  const days = meta.reviewWindowDays;
  const hours = DEFAULTS.halfLifeHours;
  return (
    <>
      <PageHero
        title={t("about.title")}
        text={t("about.text", {
          name: meta.siteName,
          every: every(meta.runIntervalMinutes, t),
          count: DEFAULTS.waveThreshold,
          days,
        })}
      />
      <AboutComic
        echo={{
          title: t("about.echo.title"),
          text: t("about.echo.text"),
          art: t("about.echo.art"),
        }}
        wave={{
          title: t("about.wave.title"),
          text: t("about.wave.text"),
          art: t("about.wave.art"),
        }}
        verdict={{
          title: t("about.verdict.title"),
          text: t("about.verdict.text", { days }),
          art: t("about.verdict.art", { days }),
          stamp: t("stamp.hit"),
        }}
      />
      <WaveHeight
        id="height"
        anchor="height"
        name={t("about.height.name")}
        note={t("about.height.note")}
        parts={[
          { name: t("about.height.echoes"), text: t("about.height.echoes.text") },
          { name: t("about.height.sources"), text: t("about.height.sources.text") },
          { name: t("about.height.attention"), text: t("about.height.attention.text") },
          { name: t("about.height.freshness"), text: t("about.height.freshness.text", { hours }) },
        ]}
        chart={{
          label: t("about.height.chart", { hours, twice: hours * 2 }),
          first: t("about.height.hours", { hours }),
          second: t("about.height.hours", { hours: hours * 2 }),
        }}
        caption={t("about.height.caption", { days: DEFAULTS.calmAfterDays })}
      />
      <IndependentSources
        id="independent"
        name={t("about.independent.name")}
        text={t("about.independent.text")}
        roles={[
          {
            name: t("about.independent.origin"),
            text: t("about.independent.origin.text"),
            kind: "origin",
          },
          {
            name: t("about.independent.pickup"),
            text: t("about.independent.pickup.text"),
            kind: "pickup",
          },
        ]}
        rule={t("about.independent.rule", { count: DEFAULTS.waveThreshold })}
        link={{ href: pathIn(SOURCES_PATH, ctx.lang, meta), text: t("about.independent.link") }}
      />
      <WhoDoesWhat
        id="who"
        anchor="who"
        name={t("about.who.name")}
        note={t("about.who.note")}
        model={{
          title: t("about.who.model"),
          items: [
            t("about.who.model.name"),
            t("about.who.model.summary"),
            t("about.who.model.test", { days }),
          ],
        }}
        code={{
          title: t("about.who.code"),
          items: [t("about.who.code.wave"), t("about.who.code.height"), t("about.who.code.test")],
          note: t("about.who.code.note"),
        }}
      />
      <RunYourOwn
        id="own"
        anchor="own"
        name={t("about.own.name")}
        note={t("about.own.note")}
        link={{ href: REPOSITORY, text: t("about.own.link") }}
        ways={[
          {
            title: t("about.own.machine"),
            text: t("about.own.machine.text"),
            command: LOCAL_COMMAND,
            link: { href: GUIDES, text: t("about.own.machine.link") },
          },
          {
            title: t("about.own.cloud"),
            text: t("about.own.cloud.text"),
            link: { href: GUIDES, text: t("about.own.cloud.link") },
          },
        ]}
      />
      <DataLinks
        id="open"
        anchor="open"
        name={t("about.open.name")}
        note={t("about.open.note")}
        items={[
          {
            title: t("about.open.atom"),
            text: t("about.open.atom.text"),
            href: pathIn(FEED_PATH, ctx.lang, meta),
          },
          {
            title: t("about.open.api"),
            text: t("about.open.api.text"),
            href: `${REPOSITORY}/issues/68`,
          },
          {
            title: t("about.open.data"),
            text: t("about.open.data.text"),
            href: `${REPOSITORY}/issues/85`,
          },
          ...(meta.mail.enabled
            ? [{ title: t("about.open.mail"), text: t("about.open.mail.text") }]
            : []),
        ]}
      />
    </>
  );
}

export async function aboutPage(ctx: RouteContext): Promise<{ document: VNode }> {
  const [meta, edition] = await Promise.all([ctx.queries.siteMeta(), ctx.queries.edition()]);
  const t = translator(ctx.lang);
  const title = `${t("nav.about")} · ${meta.siteName}`;
  const languages = pageLanguages(ctx, meta, {
    title,
    description: t("about.text", {
      name: meta.siteName,
      every: every(meta.runIntervalMinutes, t),
      count: DEFAULTS.waveThreshold,
      days: meta.reviewWindowDays,
    }),
    node: { "@type": "AboutPage" },
  });
  return {
    document: (
      <Document
        lang={ctx.lang}
        skip={t("skip.main")}
        title={title}
        head={languages.head}
        data={languages.data}
      >
        {pageMasthead({
          lang: ctx.lang,
          site: meta,
          here: ctx.url.origin,
          current: "about",
          name: meta.siteName,
          strip: pageStrip(ctx, meta, edition, languages.menu),
        })}
        <main class="page" id={MAIN_ID} tabIndex={-1}>
          {aboutMain(meta, ctx, t)}
        </main>
        {siteFooter(ctx, meta)}
      </Document>
    ),
  };
}
