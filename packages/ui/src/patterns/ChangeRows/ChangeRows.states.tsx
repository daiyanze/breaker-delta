/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import type { ChangeRowsItem, ChangeRowsProps, ChangeRun } from "./ChangeRows.tsx";
import { ChangeRows } from "./ChangeRows.tsx";

// Board 11's four runs and the button to earlier ones; a page with none;
// the last runs, with no button; and each language's own text (ADR 0020,
// section 12). The topic URLs are samples.

type Kind = ChangeRowsItem["kind"];
const TAGS: { readonly [K in Kind]: readonly [string, string, string] } = {
  wave_formed: ["New wave", "新浪", "新しい波"],
  wave_rising: ["Rising fast", "快速上升", "急上昇"],
  summary_updated: ["Summary updated", "摘要更新", "要約の更新"],
  corrected: ["Correction", "更正", "訂正"],
  withdrawn: ["Withdrawn", "撤回", "撤回"],
  verdict: ["Verdict in", "判定出炉", "判定"],
  went_flat: ["Went flat", "已平息", "凪になる"],
};
const LANGS = ["en", "zh", "ja"] as const;
type Lang = (typeof LANGS)[number];

const item = (
  lang: Lang,
  id: string,
  kind: Kind,
  title: string,
  detail: string,
  time: string,
): ChangeRowsItem => ({
  id,
  kind,
  tag: TAGS[kind][LANGS.indexOf(lang)] ?? "",
  title: { text: title, lang, href: `${lang === "en" ? "" : `/${lang}`}/topic/${id}` },
  detail: { text: detail, lang },
  time: { text: time, at: `2026-11-19T${time}:00+09:00` },
});

const run = (name: string, note: string, rows: readonly ChangeRowsItem[]): ChangeRun => ({
  id: `changes-${name.replace(":", "")}`,
  name,
  note,
  rows,
});

const en = (id: string, kind: Kind, title: string, detail: string, time: string) =>
  item("en", id, kind, title, detail, time);

const BOARD: readonly ChangeRun[] = [
  run("14:00", "4 changes in this edition", [
    en(
      "c1",
      "wave_formed",
      "Open-weights model ships at a quarter of flagship pricing",
      "A third independent source picked it up.",
      "14:02",
    ),
    en(
      "c2",
      "wave_rising",
      "Chipmaker board rules out bringing back its founder CEO",
      "Up from 120 to 196 in 24 hours.",
      "14:00",
    ),
    en(
      "c3",
      "summary_updated",
      "Chipmaker board rules out bringing back its founder CEO",
      "Version 3, after a sixth independent source.",
      "14:00",
    ),
    en(
      "c4",
      "went_flat",
      "Smart glasses teardown",
      "Left the front page after 7 quiet days. Its page stays.",
      "14:00",
    ),
  ]),
  run("13:00", "1 change in this edition", [
    en(
      "c5",
      "summary_updated",
      "State attorney general sues an AI lab over 80 rogue-agent incidents",
      "Version 2, one more independent source.",
      "13:00",
    ),
  ]),
  run("12:00", "3 changes in this edition", [
    en(
      "c6",
      "corrected",
      "Six US banks go offline on the same afternoon",
      "The outage report count now reads “more than 500”.",
      "12:05",
    ),
    en(
      "c7",
      "withdrawn",
      "Retailer recalls a browser extension after a data leak",
      "We withdrew the summary: it named the wrong company.",
      "12:03",
    ),
    en(
      "c8",
      "verdict",
      "State sues an AI lab over training data",
      "Our call was a hit. Ruled by the desk on Nov 20.",
      "12:01",
    ),
  ]),
  run("11:00", "1 change in this edition", [
    en(
      "c9",
      "wave_formed",
      "Black Friday decoy discounts: 29% of 351 deals saved nothing",
      "Two independent sources.",
      "11:00",
    ),
  ]),
];

const board: ChangeRowsProps = {
  runs: BOARD,
  empty: "Nothing has changed yet.",
  earlier: { href: "/changes?before=20261119T0200", text: "Show earlier editions" },
};

export default states(ChangeRows, {
  default: board,
  last: { runs: BOARD.slice(2), empty: board.empty },
  empty: {
    runs: [],
    empty: "Nothing has changed yet. After each scan, what changed shows here.",
  },
  long: {
    runs: [
      run("23:00", "12 changes in this edition, the most since the radar started reading sources", [
        en(
          "l1",
          "summary_updated",
          "Chipmaker board rules out bringing back its founder CEO after an internationalisation dispute that ran for three weeks",
          "Version 3: https://example.com/a-very-long-path-without-a-single-space-in-it-at-all",
          "23:59",
        ),
        en("l2", "withdrawn", "Recall", "Withdrawn.", "23:58"),
      ]),
    ],
    empty: "Nothing has changed yet.",
    earlier: {
      href: "/changes?before=20261119T1400",
      text: "Show the editions from before eleven at night yesterday",
    },
  },
  zh: {
    runs: [
      run("12:00", "这一版有 3 处变化", [
        item(
          "zh",
          "z1",
          "corrected",
          "美国六家银行同一个下午相继下线",
          "故障报告数现在写作“超过 500”。",
          "12:05",
        ),
        item(
          "zh",
          "z2",
          "withdrawn",
          "零售商因数据泄露召回一款浏览器扩展",
          "我们撤回了摘要：它写错了公司名。",
          "12:03",
        ),
        item(
          "zh",
          "z3",
          "verdict",
          "州政府就训练数据起诉一家 AI 实验室",
          "我们的判断命中了。编辑部于 11 月 20 日裁定。",
          "12:01",
        ),
      ]),
    ],
    empty: "还没有任何变化。",
    earlier: { href: "/zh/changes?before=20261119T0200", text: "查看更早的版次" },
  },
  ja: {
    runs: [
      run("14:00", "この版の変化は 2 件", [
        item(
          "ja",
          "j1",
          "wave_formed",
          "オープンウェイトのモデル、旗艦の 4 分の 1 の価格で公開",
          "3 つ目の独立した情報源が取り上げた。",
          "14:02",
        ),
        item(
          "ja",
          "j2",
          "went_flat",
          "スマートグラスの分解レポート",
          "静かな 7 日を経て一面から外れた。ページは残る。",
          "14:00",
        ),
      ]),
    ],
    empty: "まだ変化はありません。",
    earlier: { href: "/ja/changes?before=20261119T0200", text: "前の版を見る" },
  },
});
