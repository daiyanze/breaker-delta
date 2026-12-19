/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import { type ReportLine, Reports, type ReportsProps } from "./Reports.tsx";

// Sample data from board 01 (the week of Nov 16), written out in English,
// and in Chinese and Japanese for the states that follow the language.

const line = (text: string, height: number, isNew = false, lang = "en"): ReportLine => ({
  title: { text, lang },
  height,
  isNew,
});

const base: ReportsProps = {
  title: "Daily, weekly, monthly",
  note: "No time to look every hour? Read these three.",
  tiles: [
    {
      kind: "daily",
      name: "Daily",
      period: "Thursday, Nov 19",
      href: "/reports/daily/2026-11-19",
      action: "Read today's report",
      figures: "16 waves so far, 9 new today",
      waves: [
        line("Chipmaker's board rules out the founder's return as CEO", 196),
        line("State AG sues AI lab over 80 runaway-agent incidents", 181, true),
        line("Six US banks go offline in the same afternoon", 171, true),
        line("Security agencies warn about an open-source AI hacking tool", 151, true),
      ],
    },
    {
      kind: "weekly",
      name: "Weekly",
      period: "Nov 16 to 22",
      href: "/reports/weekly/2026-11-16",
      action: "Read this week's report",
      figures: "41 waves so far, 33 new this week",
      waves: [
        line("Chipmaker's board rules out the founder's return as CEO", 212, true),
        line("Benchmarks and disputes over the new flagship model", 188, true),
        line("State AG sues AI lab over 80 runaway-agent incidents", 181, true),
        line("Assistant wallets: three ways an agent pays for you", 160),
      ],
    },
    {
      kind: "monthly",
      name: "Monthly",
      period: "November 2026",
      href: "/reports/monthly/2026-11",
      action: "Read this month's report",
      figures: "118 waves so far, 104 new this month",
      waves: [
        line("Benchmarks and disputes over the new flagship model", 231, true),
        line("Chipmaker's board rules out the founder's return as CEO", 212, true),
        line("Open-weights model ships at a quarter of the flagship's price", 190, true),
        line("Two clouds ban agents from reselling compute", 149, true),
      ],
    },
  ],
};

const [daily, weekly] = base.tiles as [ReportsProps["tiles"][0], ReportsProps["tiles"][0]];

export default states(Reports, {
  default: base,
  // A site's first days: the three reports hold the same few waves.
  few: {
    ...base,
    tiles: base.tiles.map((t) => ({ ...t, waves: daily.waves.slice(0, 1) })),
  },
  // Only one report has a wave yet.
  one: { ...base, tiles: [daily] },
  long: {
    ...base,
    tiles: [
      {
        ...daily,
        waves: [
          line(
            "Chipmaker's board rules out the founder's return as chief executive after a week of public pressure from three of its largest shareholders",
            196,
          ),
          ...daily.waves.slice(1),
        ],
      },
      weekly,
      ...base.tiles.slice(2),
    ],
  },
  zh: {
    title: "日报、周报、月报",
    note: "没空每小时来看，就读这三份。",
    tiles: [
      {
        kind: "daily",
        name: "日报",
        period: "11月19日 星期四",
        href: "/zh-hans/reports/daily/2026-11-19",
        action: "读今天的日报",
        figures: "到现在 16 个浪，今天新成 9 个",
        waves: [
          line("芯片厂董事会排除创始人回归 CEO 的可能", 196, false, "zh-Hans"),
          line("州检察长就 80 起失控智能体事件起诉一家 AI 实验室", 181, true, "zh-Hans"),
          line("美国六家银行同一个下午相继宕机", 171, true, "zh-Hans"),
        ],
      },
      {
        kind: "weekly",
        name: "周报",
        period: "11月16日 至 22日",
        href: "/zh-hans/reports/weekly/2026-11-16",
        action: "读本周的周报",
        figures: "到现在 41 个浪，本周新成 33 个",
        waves: [
          line("芯片厂董事会排除创始人回归 CEO 的可能", 212, true, "zh-Hans"),
          line("新旗舰模型的跑分与争议持续发酵", 188, true, "zh-Hans"),
        ],
      },
      {
        kind: "monthly",
        name: "月报",
        period: "2026年11月",
        href: "/zh-hans/reports/monthly/2026-11",
        action: "读本月的月报",
        figures: "到现在 118 个浪，本月新成 104 个",
        waves: [
          line("新旗舰模型的跑分与争议持续发酵", 231, true, "zh-Hans"),
          line("芯片厂董事会排除创始人回归 CEO 的可能", 212, true, "zh-Hans"),
        ],
      },
    ],
  },
  ja: {
    title: "日報・週報・月報",
    note: "毎時は見られない方へ、この 3 つを。",
    tiles: [
      {
        kind: "daily",
        name: "日報",
        period: "11月19日 木曜日",
        href: "/ja/reports/daily/2026-11-19",
        action: "今日の日報を読む",
        figures: "これまでに波 16 件、今日できた波 9 件",
        waves: [
          line("半導体大手の取締役会、創業者の CEO 復帰を否定", 196, false, "ja"),
          line("州司法長官、暴走エージェント 80 件で AI 研究所を提訴", 181, true, "ja"),
        ],
      },
    ],
  },
});
