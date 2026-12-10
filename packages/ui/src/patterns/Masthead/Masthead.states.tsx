/** @jsxImportSource preact */
import ThemeSwitch from "../../primitives/ThemeSwitch/ThemeSwitch.island.tsx";
import { states } from "../../runtime/index.ts";
import { LanguageMenu } from "../LanguageMenu/LanguageMenu.tsx";
import { Masthead, type MastheadLink } from "./Masthead.tsx";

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
    tools: (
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
    ),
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
  // The Japanese word for a beat is open (#482); the board's draft is used here.
  compactJa: {
    home: "/ja/",
    name: "Breaker Delta",
    navLabel: "セクション",
    sectionsLabel: "セクション",
    localName: { text: "波頭", reading: "なみがしら" },
    links: landing(["エディション", "しくみ", "的中記録", "自分で動かす"]),
    compact: true,
    tools: landingTools(
      "ja",
      "言語：日本語",
      "ダークモードに切り替える",
      "ライトモードに切り替える",
    ),
  },
});
