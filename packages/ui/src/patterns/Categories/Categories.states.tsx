/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import { Categories, type CategoriesProps, type CategoryWave } from "./Categories.tsx";

// Sample data from board 01 (the 14:00 edition of Nov 19), written out in
// English, and in Chinese and Japanese for the states that follow the language.

const wave = (
  slug: string,
  text: string,
  height: number,
  isNew = false,
  lang = "en",
): CategoryWave => ({
  href: `/topic/${slug}`,
  title: { text, lang },
  height,
  isNew,
});

const base: CategoriesProps = {
  title: "Sections",
  note: "Eight sections, each with its tallest waves.",
  categories: [
    {
      key: "models",
      name: "Models",
      count: "3 waves",
      waves: [
        wave("flagship-benchmarks", "Benchmarks and disputes over the new flagship model", 144),
        wave("small-models", "Small models run long contexts on the device", 61),
        wave("multimodal-eval", "A new baseline for multimodal evaluation", 44),
      ],
    },
    {
      key: "agents",
      name: "Agents",
      count: "4 waves",
      waves: [
        wave("assistant-wallet", "Assistant wallets: three ways an agent pays for you", 124),
        wave("cloud-agents", "Two clouds ban agents from reselling compute", 99),
        wave("agent-week", "A week after the super-agent launch", 80),
        wave("agent-registry", "A public registry for agent tool servers opens", 49),
      ],
    },
    {
      key: "developer-tools",
      name: "Developer tools",
      count: "2 waves",
      waves: [
        wave("browser-permissions", "Browser vendor adds a permissions prompt for agents", 74),
        wave("cli-billing", "A command-line assistant starts billing per task", 52),
      ],
    },
    {
      key: "open-source",
      name: "Open source",
      count: "2 waves",
      waves: [
        wave(
          "open-weights",
          "Open-weights model ships at a quarter of the flagship's price",
          126,
          true,
        ),
        wave("framework-license", "An inference framework changes its licence", 47),
      ],
    },
    {
      key: "research",
      name: "Research",
      count: "1 wave",
      waves: [
        wave("interpretability-map", "Interpretability team publishes a circuit map", 58, true),
      ],
    },
    {
      key: "infrastructure-chips",
      name: "Infrastructure and chips",
      count: "2 waves",
      waves: [
        wave("chipmaker-ceo", "Chipmaker's board rules out the founder's return as CEO", 196),
        wave("inference-outage", "Postmortem of last week's inference outage", 68),
      ],
    },
    {
      key: "security",
      name: "Security",
      count: "2 waves",
      waves: [
        wave("six-banks-offline", "Six US banks go offline in the same afternoon", 171, true),
        wave(
          "oss-hacking-tool",
          "Security agencies warn about an open-source AI hacking tool",
          151,
          true,
        ),
      ],
    },
    {
      key: "policy-business",
      name: "Policy and business",
      count: "3 waves",
      waves: [
        wave("ag-sues-agents", "State AG sues AI lab over 80 runaway-agent incidents", 181, true),
        wave("black-friday", "Black Friday: 29% of 351 deals save nothing", 131, true),
        wave("robotaxi", "Robotaxi permit expands to two more cities", 63),
      ],
    },
  ],
};

export default states(Categories, {
  default: base,
  few: { ...base, note: "Two sections have a wave now.", categories: base.categories.slice(5, 7) },
  one: {
    ...base,
    note: "One section has a wave now.",
    categories: base.categories.slice(4, 5),
  },
  long: {
    ...base,
    categories: base.categories.map((c, i) =>
      i === 1
        ? {
            ...c,
            waves: c.waves.map((w, j) =>
              j === 0
                ? {
                    ...w,
                    title: {
                      text: "Assistant wallets arrive at three of the largest chat products in one week, and each lets an agent pay on your behalf in a different way",
                      lang: "en",
                    },
                  }
                : w,
            ),
          }
        : c,
    ),
  },
  zh: {
    title: "板块",
    note: "两个板块，各自最高的浪。",
    categories: [
      {
        key: "security",
        name: "安全",
        count: "2 个浪",
        waves: [
          wave("six-banks-offline", "美国六家银行同一个下午相继宕机", 171, true, "zh-Hans"),
          wave("oss-hacking-tool", "安全机构就一款开源 AI 黑客工具发出警告", 151, true, "zh-Hans"),
        ],
      },
      {
        key: "models",
        name: "模型",
        count: "1 个浪",
        waves: [
          wave("flagship-benchmarks", "新旗舰模型的跑分与争议持续发酵", 144, false, "zh-Hans"),
        ],
      },
    ],
  },
  ja: {
    title: "セクション",
    note: "2 つのセクション、それぞれの高い波。",
    categories: [
      {
        key: "security",
        name: "セキュリティ",
        count: "波 2 件",
        waves: [
          wave("six-banks-offline", "米 6 銀行が同じ午後に相次いで停止", 171, true, "ja"),
          wave("oss-hacking-tool", "オープンソースの AI ハッキングツールに警告", 151, true, "ja"),
        ],
      },
      {
        key: "models",
        name: "モデル",
        count: "波 1 件",
        waves: [
          wave("flagship-benchmarks", "新フラッグシップモデルのベンチマーク論争", 144, false, "ja"),
        ],
      },
    ],
  },
});
