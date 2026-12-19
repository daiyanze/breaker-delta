/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import { Ranking, type RankingProps, type RankingRow } from "./Ranking.tsx";

// Sample data from board 01 (the 14:00 edition of Nov 19), written out in
// English, and in Chinese and Japanese for the states that follow the language.

const TOP = 196;

const row = (
  slug: string,
  text: string,
  height: number,
  isNew = false,
  lang = "en",
): RankingRow => ({
  href: `/topic/${slug}`,
  title: { text, lang },
  height,
  isNew,
  share: Math.round((height / TOP) * 100),
});

const ROWS = [
  row("chipmaker-ceo", "Chipmaker's board rules out the founder's return as CEO", 196),
  row("ag-sues-agents", "State AG sues AI lab over 80 runaway-agent incidents", 181, true),
  row("six-banks-offline", "Six US banks go offline in the same afternoon", 171, true),
  row("oss-hacking-tool", "Security agencies warn about an open-source AI hacking tool", 151, true),
  row("flagship-benchmarks", "Benchmarks and disputes over the new flagship model", 144),
  row("black-friday", "Black Friday: 29% of 351 deals save nothing", 131, true),
  row("open-weights", "Open-weights model ships at a quarter of the flagship's price", 126, true),
  row("assistant-wallet", "Assistant wallets: three ways an agent pays for you", 124),
  row("cloud-agents", "Two clouds ban agents from reselling compute", 99),
  row("agent-week", "A week after the super-agent launch", 80),
];

const base: RankingProps = {
  title: "Wave ranking",
  note: "By wave height, the ten tallest of 27 waves.",
  rows: ROWS,
  all: { href: "/waves", text: "See the whole ranking" },
};

export default states(Ranking, {
  default: base,
  few: { ...base, note: "By wave height, 3 waves.", rows: ROWS.slice(0, 3) },
  one: { ...base, note: "By wave height, 1 wave.", rows: ROWS.slice(0, 1) },
  long: {
    ...base,
    rows: ROWS.map((r, i) =>
      i === 8
        ? {
            ...r,
            title: {
              text: "Two of the largest cloud providers ban autonomous agents from reselling compute they rent on a customer's behalf, and a third says it will follow next quarter",
              lang: "en",
            },
          }
        : r,
    ),
  },
  // A report's page: the earlier and the later period, no whole ranking.
  report: {
    title: "Tallest waves of the week",
    note: "By each wave's peak, the 10 tallest of 27.",
    rows: ROWS,
    links: [
      { href: "/reports/weekly/2026-11-09", text: "Earlier: Nov 9 to 15" },
      { href: "/reports/weekly/2026-11-23", text: "Later: Nov 23 to 29" },
    ],
  },
  zh: {
    title: "海浪排名",
    note: "按浪高排，27 个浪里最高的十个。",
    all: { href: "/zh-hans/waves", text: "看完整排名" },
    rows: [
      row("chipmaker-ceo", "芯片厂董事会排除创始人回归 CEO 的可能", 196, false, "zh-Hans"),
      row(
        "ag-sues-agents",
        "州检察长就 80 起失控智能体事件起诉一家 AI 实验室",
        181,
        true,
        "zh-Hans",
      ),
      row("six-banks-offline", "美国六家银行同一个下午相继宕机", 171, true, "zh-Hans"),
      row("oss-hacking-tool", "安全机构就一款开源 AI 黑客工具发出警告", 151, true, "zh-Hans"),
      row("flagship-benchmarks", "新旗舰模型的跑分与争议持续发酵", 144, false, "zh-Hans"),
    ],
  },
  ja: {
    title: "波のランキング",
    note: "波の高さ順、27 の波の上位 10。",
    all: { href: "/ja/waves", text: "ランキングをすべて見る" },
    rows: [
      row("chipmaker-ceo", "半導体大手の取締役会、創業者の CEO 復帰を否定", 196, false, "ja"),
      row(
        "ag-sues-agents",
        "州司法長官、暴走エージェント 80 件で AI 研究所を提訴",
        181,
        true,
        "ja",
      ),
      row("six-banks-offline", "米 6 銀行が同じ午後に相次いで停止", 171, true, "ja"),
    ],
  },
});
