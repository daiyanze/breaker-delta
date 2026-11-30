/** @jsxImportSource preact */
import type { FilterItem, FiltersProps } from "../../primitives/Filters/Filters.tsx";
import { states } from "../../runtime/index.ts";
import { PageHero } from "./PageHero.tsx";

// Sample data from boards 11, 13 and 15. The title's length, the text's and
// the number of filters set the layout, so long text in each language and a
// header without filters are states (ADR 0020, section 12). The URLs are
// samples: the pages that own them are #134, #135 and #136.

/** Samples of a kind's query value, one per filter after the first, in board 11's order. */
const KINDS = [
  "wave_formed",
  "rising",
  "summary_updated",
  "corrected",
  "withdrawn",
  "verdict",
  "went_flat",
];

const changes = (path: string, label: string, labels: readonly string[]): FiltersProps => ({
  label,
  items: labels.map(
    (text, i): FilterItem => ({
      href: i === 0 ? path : `${path}?type=${KINDS[i - 1]}`,
      label: text,
      current: i === 0,
    }),
  ),
});

/** Items whose URL also holds a search, kept beside the filter; the third is current. */
const kept = (path: string, label: string, labels: readonly string[]): FiltersProps => ({
  label,
  items: labels.map(
    (text, i): FilterItem => ({
      href: i === 0 ? `${path}?q=chips` : `${path}?q=chips&filter=${i}`,
      label: text,
      current: i === 2,
    }),
  ),
});

export default states(PageHero, {
  default: {
    title: "What changed?",
    text: "Every hour the stand gets a new edition. This is the list of what is different from the one before: waves that formed, rose, went flat, every summary we rewrote, corrected or withdrew, and every call that was judged.",
    filters: changes("/changes", "Filter", [
      "Everything",
      "New waves",
      "Rising",
      "Summaries",
      "Corrections",
      "Withdrawn",
      "Verdicts",
      "Went flat",
    ]),
  },
  echoes: {
    title: "Every echo.",
    text: "An echo is one item from one source, exactly as it was published. Most never become waves. All 214 from today are here, with their original headlines and links.",
    filters: kept("/echoes", "Filter", [
      "All sources",
      "Forums",
      "Code hosts",
      "Lab blogs",
      "Key accounts",
      "Press",
      "Newsletters",
    ]),
  },
  "no-filters": {
    title: "Where we listen.",
    text: "23 of 24 source groups reported at 14:00. One is late. A group counts as a single source, however many outlets or accounts are inside it.",
  },
  long: {
    title: "Everything that changed since yesterday’s internationalisation announcement",
    text: "Every hour the stand gets a new edition. This is the list of what is different from the one before, with the address https://example.com/a-very-long-path-without-a-single-space-in-it-at-all to show that a long word breaks instead of pushing the page wider.",
    filters: kept("/changes", "Filter the changes by what kind of change they are", [
      "Everything that changed since the last scan of every source group we read",
      "New waves",
      "Waves that rose by more than half in the last 24 hours",
      "Rising",
      "Summaries that were rewritten after a new source came in",
      "Summaries",
      "Corrections",
      "Withdrawn",
      "Verdicts",
      "Verdicts that were confirmed by a person",
      "Went flat",
      "Went flat today",
    ]),
  },
  zh: {
    title: "有什么变化？",
    text: "报摊每小时换一版。这里列出这一版和上一版的不同：新成的、上涨的、平息的浪，每一条改写、更正或撤回的摘要，以及每一个有了结论的判断。",
    filters: changes("/zh/changes", "筛选", [
      "全部",
      "新成的浪",
      "上涨",
      "摘要",
      "更正",
      "撤回",
      "判定",
      "退潮",
    ]),
  },
  ja: {
    title: "何が変わった？",
    text: "売り場の版は毎時入れ替わります。ここには前の版との違いを並べます。新しい波、高くなった波、凪いだ波、書き直し・訂正・撤回された要約、そして判定が出た予測です。",
    filters: changes("/ja/changes", "絞り込み", [
      "すべて",
      "新しい波",
      "上昇",
      "要約",
      "訂正",
      "撤回",
      "判定",
      "凪",
    ]),
  },
  "long-zh": {
    title: "自从昨天那一版以来到底有哪些故事发生了变化？",
    text: "报摊每小时换一版。这里列出这一版和上一版的不同：新成的、上涨的、平息的浪，每一条改写、更正或撤回的摘要，以及每一个由人确认、有了结论的判断。没有变化的浪不会出现在这里。",
    filters: kept("/zh/changes", "按变化的种类筛选", [
      "自从上一次扫描所有数据源以来发生的全部变化",
      "新成的浪",
      "过去二十四小时内上涨超过一半的浪",
      "摘要",
      "有新来源跟进之后重新改写过的摘要",
      "更正",
      "撤回",
      "判定",
      "由人确认过的判定",
      "退潮",
      "今天退潮",
      "这一周里新成又已经平息的浪",
    ]),
  },
  "long-ja": {
    title: "きのうの版からどの話題がどのように変わったのか？",
    text: "売り場の版は毎時入れ替わります。ここには前の版との違いを並べます。新しい波、高くなった波、凪いだ波、書き直し・訂正・撤回された要約、そして人が確認して判定が出た予測です。変わらなかった波はここには出ません。",
    filters: kept("/ja/changes", "変化の種類で絞り込む", [
      "すべてのソースを前回スキャンしてから起きたすべての変化",
      "新しい波",
      "この二十四時間で半分以上高くなったアップデートのある波",
      "要約",
      "新しいソースが加わって書き直された要約",
      "訂正",
      "撤回",
      "判定",
      "人が確認した判定",
      "凪",
      "きょう凪いだ波",
      "今週できてもう凪いだ波",
    ]),
  },
});
