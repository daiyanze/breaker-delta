/** @jsxImportSource preact */

import { states } from "../../runtime/index.ts";
import { BeatCard } from "./BeatCard.tsx";

// Labels from the landing strings (`apps/landing/src/core/strings/`). The
// figures and headlines are catalog samples, not the boards' demo data: the
// page takes both from the beat's board (ADR 0026, section 4).
const en = {
  name: "AI and tech",
  line: "Models, chips, agents and the companies behind them.",
  live: "Live",
  href: "https://ai-tech.example.org",
  open: "Open the beat",
  host: "ai-tech.example.org",
  figures: [
    { value: "12", label: "waves up" },
    { value: "3", label: "new today" },
    { value: "142", label: "tallest wave", accent: true },
  ],
  board: {
    kicker: "Tallest wave right now",
    waves: [
      { headline: "A chip export rule is redrawn overnight" },
      { headline: "An open model tops a coding benchmark", height: "118" },
      { headline: "A cloud region goes dark for an hour", height: "97" },
    ],
    front: { href: "https://ai-tech.example.org", label: "Read the whole front page" },
  },
  catLabel: "Delta the cat, napping",
};

const zh = {
  ...en,
  name: "AI 与科技",
  line: "模型、芯片、智能体，以及它们背后的公司。",
  live: "运行中",
  open: "打开这个版面",
  figures: [
    { value: "12", label: "个浪" },
    { value: "3", label: "今天新成" },
    { value: "142", label: "最高的浪", accent: true },
  ],
  board: {
    kicker: "此刻最高的浪",
    waves: [
      { headline: "芯片出口规则一夜之间重新划定" },
      { headline: "一个开源模型登顶编程评测", height: "118" },
      { headline: "一个云区域停摆一小时", height: "97" },
    ],
    front: { href: "https://ai-tech.example.org/zh/", label: "看完整头版" },
  },
  catLabel: "打盹的猫 Delta",
};

const ja = {
  ...en,
  name: "AI・テック",
  line: "モデル、チップ、エージェント、そしてその背後の企業。",
  live: "稼働中",
  open: "この版を開く",
  figures: [
    { value: "12", label: "波の数" },
    { value: "3", label: "きょう新たに" },
    { value: "142", label: "最も高い波", accent: true },
  ],
  board: {
    kicker: "いまいちばん高い波",
    waves: [
      { headline: "半導体の輸出規則、一夜で引き直し" },
      { headline: "オープンなモデルがコーディング評価で首位に", height: "118" },
      { headline: "クラウドのリージョンが1時間停止", height: "97" },
    ],
    front: { href: "https://ai-tech.example.org/ja/", label: "一面をすべて読む" },
  },
  catLabel: "昼寝中の猫のDelta",
};

const bare = <T extends { figures?: unknown; board?: unknown }>({
  figures: _f,
  board: _b,
  ...rest
}: T) => rest;

export default states(BeatCard, {
  default: en,
  noBoard: bare(en),
  oneWave: {
    ...en,
    figures: [
      { value: "1", label: "waves up" },
      { value: "1", label: "new today" },
      { value: "64", label: "tallest wave", accent: true },
    ],
    board: { ...en.board, waves: [{ headline: "A chip export rule is redrawn overnight" }] },
  },
  long: {
    ...en,
    name: "Artificial intelligence, semiconductors and the technology industry",
    line: `${en.line} ${en.line}`,
    host: "artificial-intelligence-and-technology.example.org",
    board: {
      ...en.board,
      waves: [
        {
          headline:
            "A sweeping new export rule on advanced chips is redrawn overnight after a week of talks between regulators",
        },
        {
          headline: "Un modèle ouvert arrive en tête d’un banc d’essai de programmation",
          lang: "fr",
          height: "1,118",
        },
        { headline: "A cloud region goes dark for an hour", height: "97" },
      ],
    },
  },
  zh,
  ja,
  noBoardZh: bare(zh),
  noBoardJa: bare(ja),
});
