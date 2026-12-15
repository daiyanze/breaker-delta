/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import { TopicHeader, type TopicHeaderProps } from "./TopicHeader.tsx";

// Board 03's topic, in each language with its own sample text; the other
// states change what the layout depends on. `flat` and `merged` are board
// 44's later states (#151).
const EN: TopicHeaderProps = {
  id: "topic-title",
  breadcrumb: "Breadcrumb",
  home: { href: "/", label: "Front page" },
  here: "Founder CEO ousted",
  copy: {
    path: "/topic/chipmaker-board-founder-ceo",
    label: "Copy link",
    copied: "Copied",
    failed: "Not copied",
  },
  json: { href: "/api/v1/topics/chipmaker-board-founder-ceo", label: "Get the JSON" },
  kicker: "Tallest wave right now",
  title: { lang: "en", text: "Chipmaker board rules out bringing back its founder CEO" },
  lead: "6 independent sources have reported this story, in 31 echoes. Breaker Delta called it a wave on Nov 12, 18:00; its wave height is now 196.",
  fading: false,
  height: 196,
  stackLabel: "Echoes stacking into a wave, 12 layers high",
  delta: "Up 63% in 24 hours.",
  cells: [
    { main: "Number 1", note: "of 16 on the front page", short: "of 16" },
    {
      main: "6 sources",
      note: "independent",
      dots: { origin: 2, pickup: 4, label: "2 where it started, 4 that picked it up" },
    },
    { main: "31 echoes", note: "fetched so far" },
    { main: "Nov 12, 18:00", note: "a wave since then" },
  ],
};

const [rank, sources, echoes, since] = EN.cells;
const { kicker: _kicker, here: _here, delta: _delta, ...bare } = EN;

export default states(TopicHeader, {
  default: EN,
  fading: {
    ...bare,
    here: "Smart glasses teardown",
    title: { lang: "en", text: "Teardown finds a second camera in the smart glasses" },
    fading: true,
    height: 88,
    stackLabel: "Echoes stacking into a wave, 5 layers high",
    delta: "Down 18% in 24 hours.",
    cells: [{ ...rank, main: "Number 9" }, sources, echoes, since],
  },
  flat: {
    ...bare,
    notes: [
      ["This wave went flat on Nov 12. The page stays as a record; no new echoes are added to it."],
    ],
    title: { lang: "en", text: "Chipmaker delays its Arizona plant by a year" },
    lead: "4 independent sources reported this story, in 12 echoes. Breaker Delta called it a wave on Nov 6, 09:00; it went flat on Nov 12, 09:00.",
    fading: true,
    height: 6,
    peak: { height: 142, label: "at its peak" },
    stackLabel: "Echoes stacking into a wave, 3 layers high",
    cells: [
      { main: "Nov 6, 09:00", note: "became a wave" },
      { main: "Nov 10", note: "high water, 142" },
      { main: "Nov 12", note: "went flat" },
      { main: "6 sources", note: "independent" },
    ],
  },
  merged: {
    ...EN,
    notes: [
      [
        "Includes “",
        { lang: "ja", text: "創業者 CEO 退任" },
        "”, merged on Nov 14. Its 9 echoes are in the clippings below.",
      ],
    ],
  },
  many: {
    ...EN,
    cells: [
      rank,
      {
        main: "14 sources",
        note: "independent",
        dots: { origin: 5, pickup: 9, label: "5 where it started, 9 that picked it up" },
      },
      echoes,
      since,
    ],
  },
  save: {
    ...EN,
    save: {
      href: "/og/topic/chipmaker-board-founder-ceo/en-tall.png",
      file: "chipmaker-board-founder-ceo-en.png",
      label: "Save image",
    },
  },
  long: {
    ...EN,
    notes: [
      [
        "Includes “",
        {
          lang: "en",
          text: "Donaudampfschifffahrtselektrizitätenhauptbetriebswerkbauunterbeamtengesellschaft and eleven other companies deny a merger",
        },
        "”, merged on Nov 14. Its 1,204 echoes are in the clippings below.",
      ],
      ["Includes “Founder CEO ousted”, merged on Nov 15. Its 9 echoes are in the clippings below."],
    ],
    here: "A short title that is not short at all and goes on until the breadcrumb line has no room left for the two buttons beside it, whether the page is as wide as a desk or as narrow as a phone",
    title: {
      lang: "en",
      text: "Donaudampfschifffahrtselektrizitätenhauptbetriebswerkbauunterbeamtengesellschaft and eleven other companies announce a merger nobody expected",
    },
    height: 1204,
    stackLabel: "Echoes stacking into a wave, 15 layers high",
    delta: "Up again after going flat.",
    cells: [
      { main: "Number 1,024", note: "of 12,288 on the front page", short: "of 12,288" },
      sources,
      { main: "31,415 echoes", note: "fetched so far, and the next scan is in an hour" },
      since,
    ],
  },
  zh: {
    ...EN,
    breadcrumb: "当前位置",
    home: { href: "/zh/", label: "头版" },
    here: "创始人 CEO 出局",
    copy: {
      path: "/zh/topic/chipmaker-board-founder-ceo",
      label: "复制链接",
      copied: "已复制",
      failed: "未能复制",
    },
    json: { ...EN.json, label: "获取 JSON" },
    kicker: "此刻最高的浪",
    title: { lang: "zh", text: "芯片制造商董事会排除创始人回任 CEO 的可能" },
    lead: "6 个独立来源报道了这件事，共 31 条回声。Breaker Delta 在 11月12日 18:00 判定它成浪，现在浪高 196。",
    stackLabel: "回波叠成浪，高 12 层",
    delta: "24 小时内上涨 63%。",
    cells: [
      { main: "第 1 名", note: "头版共 16 个浪", short: "共 16 个" },
      {
        main: "6 个来源",
        note: "各自独立",
        dots: { origin: 2, pickup: 4, label: "2 个是故事开始的来源，4 个后来跟进" },
      },
      { main: "31 条回波", note: "目前抓取到的" },
      { main: "11月12日 18:00", note: "成浪至今" },
    ],
  },
  ja: {
    ...EN,
    breadcrumb: "現在の位置",
    home: { href: "/ja/", label: "一面" },
    here: "創業者 CEO 退任",
    copy: {
      path: "/ja/topic/chipmaker-board-founder-ceo",
      label: "リンクをコピー",
      copied: "コピー済み",
      failed: "コピー失敗",
    },
    json: { ...EN.json, label: "JSON を取得" },
    kicker: "いまいちばん高い波",
    title: { lang: "ja", text: "半導体メーカーの取締役会、創業者の CEO 復帰を否定" },
    lead: "6 の独立したソースがこの話を報じ、エコーは 31 件です。Breaker Delta は 11月12日 18:00 に波と判定し、いまの波の高さは 196 です。",
    stackLabel: "エコーが重なって波に、12 層の高さ",
    delta: "24 時間で 63% 上昇。",
    cells: [
      { main: "1 位", note: "一面の 16 の波のうち", short: "16 の波のうち" },
      {
        main: "情報源 6",
        note: "それぞれ独立",
        dots: { origin: 2, pickup: 4, label: "話が始まった情報源 2、後から取り上げた情報源 4" },
      },
      { main: "エコー 31", note: "これまでに取得" },
      { main: "11月12日 18:00", note: "からの波" },
    ],
  },
});
