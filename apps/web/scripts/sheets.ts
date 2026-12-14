/**
 * What the screenshot check (`screens.ts`, #258) takes, what it makes of a
 * difference, and what can change a picture at all, with no browser.
 * `sheets.test.ts` covers it in `check`. Imports types only: CI runs
 * `screens-key.ts` on it before `bun install`.
 */
import type { Language } from "@bd/contracts";
import type { Theme } from "@bd/ui/tokens";

/** The widths every state is captured at (#258): desktop and phone. */
export const WIDTHS = { desktop: 1440, phone: 390 } as const;
export type Width = keyof typeof WIDTHS;

/** Hover and focus are not states: the run forces them (ADR 0020, section 12). */
export const POSES = ["rest", "hover", "focus"] as const;
export type Pose = (typeof POSES)[number];

/** One page: every state of a component, in one theme, language and width. */
export interface Sheet {
  component: string;
  theme: Theme;
  lang: Language;
  width: Width;
}

export const sheetKey = (s: Sheet): string => `${s.component}.${s.theme}.${s.lang}.${s.width}`;

/** One picture's key: its sheet and its pose. `screens.ts` writes hashes under it. */
export const pictureKey = (s: Sheet, pose: Pose): string => `${sheetKey(s)}.${pose}`;

/**
 * The components whose pictures depend on the page's language (their CSS
 * asks `:lang()`, or a fallback font is picked by it). They are taken in
 * every language; the others, the same in each, in English. The nightly run
 * (`--languages`) takes every component in every language: it fails when one
 * not listed differs from English (the component then belongs here), and
 * reports one listed that never differs (a candidate for `LANGUAGE_FREE`,
 * #526). Since #147 a Chinese or Japanese page has
 * type rules and fonts of its own (body size and line, the Noto families), so
 * almost every component is here; the ones left out looked the same in every
 * language in a `--languages` run on #147's branch, and are `LANGUAGE_FREE`.
 * The components made after that run joined in #521, from a `--languages`
 * run on develop.
 */
export const LANGUAGE_DEPENDENT: ReadonlySet<string> = new Set([
  "AboutComic",
  "BackIssues",
  "Band",
  "BeatCard",
  "BeatDirectory",
  "BeatTile",
  "Button",
  "ChangeRow",
  "ChangeRows",
  "ClassifiedAd",
  "Classifieds",
  "Clipping",
  "Clippings",
  "ConsentBar",
  "CopyLink",
  "DocsPage",
  "DataLinks",
  "DateStrip",
  "DeskBar",
  "DeskField",
  "DeskList",
  "DeskMail",
  "DeskPreview",
  "DeskRow",
  "DeskSetting",
  "DeskSetup",
  "DeskSignIn",
  "DeskTabs",
  "EmptyState",
  "FadingNotices",
  "Filters",
  "Footer",
  "Headline",
  "IndependentSources",
  "Index",
  "IndexRow",
  "LandingCall",
  "LandingHero",
  "LanguageMenu",
  "Ledger",
  "MailAnswer",
  "Masthead",
  "LatestChanges",
  "NewsBox",
  "NewsImage",
  "Newsstand",
  "NextEdition",
  "NotFound",
  "Notice",
  "PageHero",
  "RecordHero",
  "RelatedWaves",
  "RunYourOwn",
  "ScanHistory",
  "SearchBox",
  "SearchEntry",
  "SearchNone",
  "SearchResults",
  "SourceEchoes",
  "SourceHeader",
  "SourceList",
  "SourceMembers",
  "SourceRow",
  "SourceTile",
  "Stamp",
  "SubscribeForm",
  "SubscriptionPrefs",
  "TextPage",
  "TicketStub",
  "TicketStubs",
  "TideTable",
  "TopicHeader",
  "VerdictMarks",
  "VerdictSteps",
  "WaveEchoes",
  "WaveField",
  "WaveHeight",
  "WaveLife",
  "WaveSteps",
  "WhatHappened",
  "WhoDoesWhat",
  "WriterScores",
]);

/**
 * The components that look the same in every language (no text, or text the
 * page's language does not touch), each checked by a `--languages` run. Every
 * component of the catalog is in exactly one of the two lists, so a new one
 * cannot be left out of both unnoticed (`sheets.test.ts`): its author picks,
 * and the nightly run checks the pick (#521).
 */
export const LANGUAGE_FREE: ReadonlySet<string> = new Set([
  "EchoStack",
  "EditionPaper",
  "Mascot",
  "NewsstandCat",
  "ThemeSwitch",
  "VerdictMark",
  "WaveArt",
]);

/** The language whose pictures stand for the others'. */
export const BASE_LANGUAGE: Language = "en";

/** The sheets of a run; with `everyLanguage`, of the nightly one. */
export function sheetsOf(
  components: readonly string[],
  themes: readonly Theme[],
  languages: readonly Language[],
  everyLanguage = false,
): Sheet[] {
  return components.flatMap((component) =>
    (Object.keys(WIDTHS) as Width[]).flatMap((width) =>
      themes.flatMap((theme) =>
        languages
          .filter(
            (lang) => everyLanguage || lang === BASE_LANGUAGE || LANGUAGE_DEPENDENT.has(component),
          )
          .map((lang) => ({ component, theme, lang, width })),
      ),
    ),
  );
}

/**
 * A pixel counts as changed when one of its channels moved by more than
 * `channel` (of 255); a state, when more than `ratio` of its box's pixels
 * changed, or its size did. A one-pixel rule fails; anti-aliasing noise on
 * one machine does not. `sheets.test.ts` pins both edges.
 */
export const THRESHOLD = { channel: 8, ratio: 0.0001 } as const;

/** Whether `changed` pixels, of a state whose box has `total`, are too many. */
export function overThreshold(changed: number, total: number): boolean {
  return changed / total > THRESHOLD.ratio;
}

/**
 * Counts the pixels of two RGBA buffers of one size that differ by more
 * than `channel` in a channel, and writes an image into `out`: changed
 * pixels red, the rest a faint copy of `before`. Self-contained, because
 * `screens.ts` runs its source in the browser, where the PNGs are decoded.
 */
export function markChanges(
  after: ArrayLike<number>,
  before: ArrayLike<number>,
  channel: number,
  out: { [i: number]: number },
): number {
  let changed = 0;
  for (let i = 0; i < after.length; i += 4) {
    let moved = false;
    for (let c = 0; c < 4; c++) {
      if (Math.abs((after[i + c] ?? 0) - (before[i + c] ?? 0)) > channel) moved = true;
    }
    if (moved) changed++;
    for (let c = 0; c < 3; c++) {
      const faint = 255 - ((255 - (before[i + c] ?? 0)) >> 3);
      out[i + c] = moved ? (c === 0 ? 255 : 0) : faint;
    }
    out[i + 3] = 255;
  }
  return changed;
}

/** One state's picture that is not as it was. */
export interface Difference {
  component: string;
  kind: "changed" | "new" | "gone";
}

/** The components whose folder one of these files is in. */
export function touchedComponents(files: readonly string[]): Set<string> {
  return new Set(
    files.flatMap(
      (f) => /^packages\/ui\/src\/(?:primitives|patterns)\/([^/]+)\//.exec(f)?.[1] ?? [],
    ),
  );
}

/**
 * The verdict on a run. A change is expected to alter the components whose
 * files it touches; a new picture has nothing to compare with. Any other
 * picture that changed or went is a surprise, which fails the run unless
 * the owner's label allows it.
 */
export function judge(
  differences: readonly Difference[],
  touched: ReadonlySet<string>,
): { surprises: string[]; lines: string[] } {
  const by = new Map<string, Record<Difference["kind"], number>>();
  for (const d of differences) {
    const counts = by.get(d.component) ?? { changed: 0, new: 0, gone: 0 };
    counts[d.kind]++;
    by.set(d.component, counts);
  }
  const surprises: string[] = [];
  const lines = [...by].sort().map(([component, counts]) => {
    const surprise = !touched.has(component) && counts.changed + counts.gone > 0;
    if (surprise) surprises.push(component);
    const what = (["changed", "new", "gone"] as const)
      .filter((kind) => counts[kind] > 0)
      .map((kind) => `${counts[kind]} ${kind}`);
    return `  ${component}: ${what.join(", ")}${surprise ? "  (its files are not in this change)" : ""}`;
  });
  return { surprises, lines };
}

/** What cannot change a picture: prose, and code no page in the catalog is made from. */
const NOT_INPUT: readonly RegExp[] = [
  /\.md$/,
  /\.test\.tsx?$/,
  /^docs\//,
  /^evals\//,
  /^apps\/web\/screenshots\//,
  /^apps\/(pipeline|local)\/(?!package\.json$)/,
  /^packages\/(judge|db|private-db)\/(?!package\.json$)/,
  /^\.github\/(?!actions\/screens-setup\/|workflows\/screens)/,
];

/** Whether a change to this file can change a picture. Unless listed above, it can. */
export function isInput(path: string): boolean {
  return !NOT_INPUT.some((p) => p.test(path));
}

/** What a commit's pictures are made from, of `git ls-tree -r`'s lines (`mode type oid<TAB>path`). */
export function inputsOf(tree: string): string {
  return tree
    .split("\n")
    .filter((line) => line !== "" && isInput(line.slice(line.indexOf("\t") + 1)))
    .join("\n");
}

/**
 * A stylesheet whose `@font-face` rules all swap their face in when its file
 * comes (`font-display: swap`). The site's are `optional`: a face whose file
 * comes after a short wait is not used on that page. Under the screenshot run
 * every file is fetched again through Playwright, cache off, so that wait was
 * a race, and the same page gave pictures with and without a Noto slice
 * (#354). A picture shows the page with its fonts, which the run waits for;
 * whether a font came in time is not part of the design.
 */
export function fontsSwap(css: string): string {
  return css.replace(/font-display\s*:\s*[a-z-]+/gi, "font-display:swap");
}

/**
 * What a `--languages` run found (#521, #526), from every sheet in every
 * language and each picture's hash, keyed `${sheetKey}.${pose}`:
 * - `free`: components not in `LANGUAGE_DEPENDENT` whose pictures differ from
 *   English in some language, which fails the run;
 * - `dependent`: components in `LANGUAGE_DEPENDENT` whose pictures equal
 *   English in every language, sheet and pose: candidates for
 *   `LANGUAGE_FREE`, reported but not failed, since a wrong entry only costs
 *   time.
 */
export function languageFindings(
  sheets: readonly Sheet[],
  taken: Readonly<Record<string, string>>,
): { free: string[]; dependent: string[] } {
  const differs = new Set<string>();
  const hash = (key: string) => {
    const value = taken[key];
    // Two missing pictures must not count as the same.
    if (value === undefined) throw new Error(`no picture taken for ${key}`);
    return value;
  };
  for (const sheet of sheets) {
    if (sheet.lang === BASE_LANGUAGE) continue;
    for (const pose of POSES) {
      const english = hash(pictureKey({ ...sheet, lang: BASE_LANGUAGE }, pose));
      if (hash(pictureKey(sheet, pose)) !== english) differs.add(sheet.component);
    }
  }
  const components = [...new Set(sheets.map((s) => s.component))].sort();
  return {
    free: components.filter((c) => !LANGUAGE_DEPENDENT.has(c) && differs.has(c)),
    dependent: components.filter((c) => LANGUAGE_DEPENDENT.has(c) && !differs.has(c)),
  };
}
