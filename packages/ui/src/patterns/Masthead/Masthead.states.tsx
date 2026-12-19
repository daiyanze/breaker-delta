/** @jsxImportSource preact */

import { SearchEntry } from "../../primitives/SearchEntry/SearchEntry.tsx";
import ThemeSwitch from "../../primitives/ThemeSwitch/ThemeSwitch.island.tsx";
import { states } from "../../runtime/index.ts";
import { LanguageMenu } from "../LanguageMenu/LanguageMenu.tsx";
import { Masthead, type MastheadBeats, type MastheadLink } from "./Masthead.tsx";

const PATHS = ["/", "/changes", "/echoes", "/record", "/sources", "/about"];

const nav = (labels: readonly string[], current = 0): MastheadLink[] =>
  labels.map((label, i) => ({ href: PATHS[i] ?? "/", label, current: i === current }));

const EN = ["Front page", "Changes", "Echoes", "Track record", "Sources", "About"];
// Board 35's navigation in each language.
const ZH = ["头版", "变化", "回波", "战绩", "来源", "关于"];
const JA = ["一面", "変更", "エコー", "的中記録", "ソース", "概要"];

const en = { home: "/", name: "Breaker Delta", navLabel: "Main", sectionsLabel: "Sections" };

// The landing page's compact masthead (`design/landing/`, #483): its four
// in-page sections and the tools in the same row.
const LANDING = ["Beats", "How it works", "Track record", "Run your own"];
const landing = (labels: readonly string[]): MastheadLink[] =>
  labels.map((label, i) => ({ href: ["#beats", "#how", "#record", "#run"][i] ?? "#", label }));
/** The beat menu's sample beats (#491), in each language. */
function beatMenu(lang: "en" | "zh" | "ja"): MastheadBeats {
  const text = {
    en: [
      "Beats",
      "Beat: AI and tech",
      "AI and tech",
      "You are here",
      "The sea",
      "Tides, ships and the ports between them.",
      "All beats at breakerdelta.com",
    ],
    zh: [
      "版面",
      "版面：AI 与科技",
      "AI 与科技",
      "你在这里",
      "海洋",
      "潮汐、船只和它们之间的港口。",
      "breakerdelta.com 上的全部版面",
    ],
    ja: [
      "版",
      "版：AI とテック",
      "AI とテック",
      "表示中の版",
      "海",
      "潮、船、そしてそのあいだの港。",
      "breakerdelta.com のすべての版",
    ],
  }[lang];
  const [heading, label, here, hereLine, sea, seaLine, all] = text as [
    string,
    string,
    string,
    string,
    string,
    string,
    string,
  ];
  return {
    heading,
    label,
    links: [
      { href: "https://ai-tech.example.org", name: here, line: hereLine, current: true },
      { href: "https://sea.example.org", name: sea, line: seaLine },
    ],
    all: { href: "https://breakerdelta.com", label: all },
  };
}

const landingTools = (lang: "en" | "zh" | "ja", label: string, toDark: string, toLight: string) => (
  <>
    <LanguageMenu
      label={label}
      links={[
        { href: "/", lang: "en", name: "English", current: lang === "en" },
        { href: "/zh/", lang: "zh", name: "中文", current: lang === "zh" },
        { href: "/ja/", lang: "ja", name: "日本語", current: lang === "ja" },
      ]}
    />
    <ThemeSwitch toDark={toDark} toLight={toLight} />
  </>
);

// The navigation's width depends on its text, so a long state and a state
// per language (ADR 0020, section 12). The phone disclosure opens by a
// click, so its open state is a starting prop; the long one is open too, so
// its list is in the phone shot. `tools` shows the row above the wordmark
// as the pages fill it.
const TOOLS = (
  <>
    <LanguageMenu
      label="Language: English"
      links={[
        { href: "/", lang: "en", name: "English", current: true },
        { href: "/zh/", lang: "zh", name: "中文", current: false },
        { href: "/ja/", lang: "ja", name: "日本語", current: false },
      ]}
    />
    <ThemeSwitch toDark="Switch to dark mode" toLight="Switch to light mode" />
  </>
);

/** The site's tools: the language menu, the theme switch and the search entry. */
const SITE_TOOLS = (
  <>
    {TOOLS}
    <SearchEntry href="/search" label="Search" />
  </>
);

export default states(Masthead, {
  default: { ...en, links: nav(EN) },
  current: { ...en, links: nav(EN, 3) },
  // The front page's line under the wordmark (#66).
  tagline: {
    ...en,
    links: nav(EN),
    heading: true,
    tagline: "News that independent sources agree on, checked again later in public.",
  },
  open: { ...en, links: nav(EN), open: true },
  tools: {
    ...en,
    links: nav(EN),
    tools: TOOLS,
  },
  long: {
    ...en,
    sectionsLabel: "All the sections of this paper",
    links: nav(
      [
        "The front page of this edition",
        "Every change since the last run",
        "All the echoes we read",
        "The track record of our calls",
        "Every source we scan",
        "About this paper and how it works",
      ],
      5,
    ),
    open: true,
  },
  // As long as the `siteName` setting lets a name be: 60 characters.
  name: {
    ...en,
    name: "The Breaker Delta Harbour Gazette and Evening Tide Chronicle",
    links: nav(EN),
  },
  zh: {
    home: "/zh/",
    name: "Breaker Delta",
    navLabel: "主导航",
    sectionsLabel: "栏目",
    localName: { text: "浪尖" },
    links: nav(ZH),
  },
  ja: {
    home: "/ja/",
    name: "Breaker Delta",
    navLabel: "メイン",
    sectionsLabel: "セクション",
    localName: { text: "波頭", reading: "なみがしら" },
    links: nav(JA),
  },
  compact: {
    ...en,
    navLabel: "Sections",
    links: landing(LANDING),
    compact: true,
    tools: landingTools("en", "Language: English", "Switch to dark mode", "Switch to light mode"),
  },
  compactOpen: {
    ...en,
    navLabel: "Sections",
    links: landing(LANDING),
    compact: true,
    open: true,
    tools: landingTools("en", "Language: English", "Switch to dark mode", "Switch to light mode"),
  },
  compactZh: {
    home: "/zh/",
    name: "Breaker Delta",
    navLabel: "栏目",
    sectionsLabel: "栏目",
    localName: { text: "浪尖" },
    links: landing(["版面", "原理", "战绩", "自己架一台"]),
    compact: true,
    tools: landingTools("zh", "语言：中文", "切换到深色模式", "切换到浅色模式"),
  },
  // A beat is 版 in Japanese (owner, 2026-12-10, #482).
  compactJa: {
    home: "/ja/",
    name: "Breaker Delta",
    navLabel: "セクション",
    sectionsLabel: "セクション",
    localName: { text: "波頭", reading: "なみがしら" },
    links: landing(["版", "しくみ", "的中記録", "自分で動かす"]),
    compact: true,
    tools: landingTools(
      "ja",
      "言語：日本語",
      "ダークモードに切り替える",
      "ライトモードに切り替える",
    ),
  },
  // The site's one-row masthead (front page redesign, 2026-12): with the
  // subscribe action, as the front page's heading with its line, with long
  // labels, in Chinese and Japanese, and with the beat menu.
  bar: { ...en, links: nav(EN), bar: true, action: { href: "#subscribe", label: "Subscribe" } },
  // The docs site's masthead (ADR 0028, amendment of 2026-12-13): the
  // pages are listed beside the text, so the row has no navigation.
  barNoLinks: { ...en, links: [], bar: true, tools: TOOLS },
  barTagline: {
    ...en,
    links: nav(EN),
    bar: true,
    heading: true,
    tagline: "News that independent sources agree on, checked again later in public.",
    action: { href: "#subscribe", label: "Subscribe" },
  },
  // With the edition in the row (owner, 2026-12-19), as the site's pages
  // fill it: the tag, the date and the count, the tools as icons and the
  // search entry among them; with no edition yet (no tag); in Chinese.
  barEdition: {
    ...en,
    links: nav(EN.slice(0, 4)),
    bar: true,
    heading: true,
    edition: {
      tag: "14:00 edition",
      date: "Thursday, Nov 19",
      dateTime: "2026-11-19",
      line: ", 16 waves up, 5 new today",
    },
    tools: SITE_TOOLS,
    action: { href: "#subscribe", label: "Subscribe" },
  },
  barEditionNone: {
    ...en,
    links: nav(EN.slice(0, 4)),
    bar: true,
    edition: {
      date: "Thursday, Nov 19",
      dateTime: "2026-11-19",
      line: ", No waves yet, first scan at 16:00",
    },
    tools: SITE_TOOLS,
  },
  barEditionZh: {
    home: "/zh/",
    name: "Breaker Delta",
    navLabel: "主导航",
    sectionsLabel: "栏目",
    localName: { text: "浪尖" },
    links: nav(ZH.slice(0, 4)),
    bar: true,
    edition: {
      tag: "14:00 版",
      date: "11月19日 星期四",
      dateTime: "2026-11-19",
      line: "，16 个浪，今天新成 5 个",
    },
    tools: SITE_TOOLS,
    action: { href: "#subscribe", label: "订阅" },
  },
  barLong: {
    ...en,
    links: nav(
      [
        "Front page of this hour",
        "Everything that changed",
        "Echoes from every source",
        "Our track record so far",
        "Sources we read",
        "About this site",
      ],
      3,
    ),
    bar: true,
    action: { href: "#subscribe", label: "Subscribe to the daily letter" },
  },
  barZh: {
    home: "/zh/",
    name: "Breaker Delta",
    navLabel: "主导航",
    sectionsLabel: "栏目",
    localName: { text: "浪尖" },
    links: nav(ZH),
    bar: true,
    action: { href: "#subscribe", label: "订阅" },
  },
  barJa: {
    home: "/ja/",
    name: "Breaker Delta",
    navLabel: "メイン",
    sectionsLabel: "セクション",
    localName: { text: "波頭", reading: "なみがしら" },
    links: nav(JA),
    bar: true,
    action: { href: "#subscribe", label: "購読する" },
  },
  barBeats: {
    ...en,
    links: nav(EN),
    bar: true,
    beats: beatMenu("en"),
    action: { href: "#subscribe", label: "Subscribe" },
  },
  // The beat menu (#491, `design/landing/BeatSite.dc.html`): closed, open
  // with this site's beat marked and two others, a long name and line, and
  // each language's text. With no beat marked the button says "Beats".
  beats: { ...en, links: nav(EN), beats: beatMenu("en") },
  beatsOpen: { ...en, links: nav(EN), beats: { ...beatMenu("en"), open: true } },
  beatsLong: {
    ...en,
    links: nav(EN),
    beats: {
      ...beatMenu("en"),
      links: [
        ...beatMenu("en").links,
        {
          href: "https://long.example.org",
          name: "Climate, energy and the industries in between",
          line: "Grid storage, carbon markets, heat pumps, and every policy that moves them, in one radar.",
        },
      ],
      open: true,
    },
  },
  beatsNoneHere: {
    ...en,
    links: nav(EN),
    beats: {
      ...beatMenu("en"),
      label: "Beats",
      links: beatMenu("en").links.filter((b) => b.current !== true),
      open: true,
    },
  },
  beatsZh: {
    home: "/zh/",
    name: "Breaker Delta",
    navLabel: "主导航",
    sectionsLabel: "栏目",
    localName: { text: "浪尖" },
    links: nav(ZH),
    beats: { ...beatMenu("zh"), open: true },
  },
  beatsJa: {
    home: "/ja/",
    name: "Breaker Delta",
    navLabel: "メイン",
    sectionsLabel: "セクション",
    localName: { text: "波頭", reading: "なみがしら" },
    links: nav(JA),
    beats: { ...beatMenu("ja"), open: true },
  },
});
