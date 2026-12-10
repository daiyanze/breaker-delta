/** @jsxImportSource preact */

import ThemeSwitch from "../../primitives/ThemeSwitch/ThemeSwitch.island.tsx";
import { states } from "../../runtime/index.ts";
import { LanguageMenu } from "../LanguageMenu/LanguageMenu.tsx";
import { Masthead } from "../Masthead/Masthead.tsx";
import { LandingHero } from "./LandingHero.tsx";

// Text from the landing strings (`apps/landing/src/core/strings/`, approved
// by the owner on 2026-12-10). Hrefs are samples. With the compact
// masthead, as the page shows it, and without, for the hero alone.
const PICTURE = {
  en: "A lighthouse on a rock sweeps its beam over rolling waves",
  zh: "礁石上的灯塔，光束扫过起伏的海浪",
  ja: "岩の上の灯台が、うねる波の上に光を走らせている",
};

const masthead = (
  <Masthead
    home="/"
    name="Breaker Delta"
    navLabel="Sections"
    sectionsLabel="Sections"
    compact
    links={[
      { href: "#beats", label: "Beats" },
      { href: "#how", label: "How it works" },
      { href: "#record", label: "Track record" },
      { href: "#run", label: "Run your own" },
    ]}
    tools={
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
    }
  />
);

const en = {
  tagline: "News, measured as waves",
  title: "Catch waves before they break.",
  intro:
    "Breaker Delta reads many independent sources every hour. One source is an echo. Two or more make a wave. Fourteen days later, we check whether we called it right.",
  primary: { href: "https://ai-tech.example.org", label: "Open the AI and tech beat" },
  secondary: { href: "#how", label: "How a wave forms" },
  pictureLabel: PICTURE.en,
  gullLabel: "Breaker the gull",
};

export default states(LandingHero, {
  default: en,
  page: { ...en, masthead },
  long: {
    ...en,
    title:
      "Catch every wave long before it breaks, across every independent source we can find in the world",
    intro: `${en.intro} ${en.intro}`,
    primary: {
      href: "https://ai-tech.example.org",
      label: "Open the artificial intelligence and technology beat",
    },
  },
  zh: {
    tagline: "把新闻量成浪",
    title: "在浪破之前，先看见它。",
    intro:
      "浪尖每小时读一遍许多彼此独立的来源。一个来源是一条回波，两个以上成浪。十四天后，我们回头检查当初的判断对不对。",
    primary: { href: "https://ai-tech.example.org/zh/", label: "打开 AI 与科技版" },
    secondary: { href: "#how", label: "浪是怎么形成的" },
    pictureLabel: PICTURE.zh,
    gullLabel: "海鸥 Breaker",
  },
  ja: {
    tagline: "ニュースを、波として測る",
    title: "波が砕ける前に、つかまえる。",
    intro:
      "波頭は、互いに独立した多くのソースを1時間ごとに読みます。ひとつのソースはエコー、ふたつ以上で波。14日後、その判断が正しかったかを確かめます。",
    primary: { href: "https://ai-tech.example.org/ja/", label: "AI・テック版を開く" },
    secondary: { href: "#how", label: "波ができるまで" },
    pictureLabel: PICTURE.ja,
    gullLabel: "カモメのBreaker",
  },
});
