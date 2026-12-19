/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import { Mosaic, type MosaicProps, type MosaicStory, type MosaicTone } from "./Mosaic.tsx";

// Sample data from board 01 (the 14:00 edition of Nov 19). The page writes
// every string; here they are written out in English, and in Chinese and
// Japanese for the states whose layout follows the language. The catalog's
// clock is fixed (`now`), so the countdown always reads the same.

const story = (
  slug: string,
  text: string,
  height: number,
  tone: MosaicTone,
  delta: string,
  sources = 4,
  echoes = 12,
  lang = "en",
): MosaicStory => ({
  href: `/topic/${slug}`,
  title: { text, lang },
  height,
  tone,
  delta,
  meta: `${sources} independent sources, ${echoes} echoes`,
});

const STORIES = [
  story(
    "ag-sues-agents",
    "State AG sues AI lab over 80 runaway-agent incidents",
    181,
    "new",
    "New",
    6,
    22,
  ),
  story(
    "six-banks-offline",
    "Six US banks go offline in the same afternoon",
    171,
    "new",
    "New",
    5,
    19,
  ),
  story(
    "oss-hacking-tool",
    "Security agencies warn about an open-source AI hacking tool",
    151,
    "new",
    "New",
  ),
  story(
    "flagship-benchmarks",
    "Benchmarks and disputes over the new flagship model keep brewing",
    144,
    "up",
    "Up 18%",
  ),
  story("black-friday", "Black Friday: 29% of 351 deals save nothing", 131, "new", "New"),
  story(
    "open-weights-quarter-price",
    "Open-weights model released at 25% of flagship pricing",
    126,
    "new",
    "New",
  ),
  story(
    "agent-wallets",
    "Agent wallets: three ways to let an agent pay",
    124,
    "fading",
    "Down 22%",
  ),
  story(
    "cloud-agent-ban",
    "Two cloud providers ban agents from ordering resources",
    99,
    "fading",
    "Down 21%",
  ),
  story(
    "super-agent-week",
    "The first week after the super agent launch",
    80,
    "fading",
    "Down 21%",
  ),
];

const MORE = [
  story("inference-outage", "Upstream inference outage: the post-mortem", 68, "fading", "Down 9%"),
  story("robotaxi-two-cities", "Robotaxi permits extend to two more cities", 63, "new", "New"),
  story(
    "small-models-on-device",
    "Small models on the device pass a context milestone",
    61,
    "up",
    "Up 12%",
  ),
  story("interpretability-roadmap", "Interpretability team publishes a roadmap", 58, "new", "New"),
  story(
    "command-line-billing",
    "Command-line assistant starts billing per task",
    52,
    "fading",
    "Down 6%",
  ),
  story("license-change", "An inference framework changes its license", 47, "fading", "Down 8%"),
  story("multimodal-benchmark", "A new multimodal benchmark is out", 44, "fading", "Down 14%"),
  story("training-data-disclosure", "EU model training-data disclosures go live", 41, "new", "New"),
];

const NEXT = {
  name: "Next edition:",
  at: "2026-11-19T15:00:00+09:00",
  time: "15:00",
  inMinutes: "in {minutes} min",
  inHours: "in {hours} h",
  inHoursMinutes: "in {hours} h {minutes} min",
  due: "due now",
  now: "2026-11-19T14:29:00+09:00",
};

const FORM = {
  action: "/subscribe",
  label: "New waves, sent to your inbox.",
  placeholder: "you@example.com",
  button: "Subscribe",
  sending: "Sending…",
  invalid: "That is not a complete email address. Check the part after the @.",
  art: "Breaker the gull, carrying a letter",
  privacy: { href: "/privacy", text: "Privacy" },
};

const EDITIONS = {
  title: "Earlier editions",
  papers: [
    { href: "/edition/20261119T0400", time: "13:00", label: "Open the 13:00 edition, 15 up" },
    { href: "/edition/20261119T0300", time: "12:00", label: "Open the 12:00 edition, 15 up" },
    { href: "/edition/20261119T0200", time: "11:00", label: "Open the 11:00 edition, 14 up" },
  ],
  next: NEXT,
  all: { href: "/edition/20261119T0500#newsstand", text: "All editions" },
};

const mosaic = (id: string, over: Partial<MosaicProps> = {}): MosaicProps => ({
  name: "Front page",
  lead: {
    ...story(
      "chipmaker-ceo",
      "Chipmaker’s board rules out founder’s return as CEO",
      196,
      "up",
      "Up 63%",
      6,
      31,
    ),
    flag: "Lead",
    kicker: "Tallest wave of the 14:00 edition",
    heightLabel: "Wave height, up 63% in 24 hours",
  },
  stories: STORIES,
  subscribe: { id: `mosaic-${id}`, ...FORM },
  editions: EDITIONS,
  more: {
    title: "8 more waves",
    note: "By height, from rank 11.",
    rows: MORE,
    all: { href: "/waves", text: "The whole ranking" },
  },
  ...over,
});

const { subscribe: _form, ...noMail } = mosaic("noMail");

export default states(Mosaic, {
  default: mosaic("default"),
  // A site that sends no email: the two tiles beside the lead reach the edge.
  noMail,
  // The lead formed today: its number is red and its ground the new waves'.
  newLead: mosaic("newLead", {
    lead: {
      ...mosaic("x").lead,
      tone: "new",
      delta: "New",
      heightLabel: "Wave height, new today",
    },
  }),
  // A quiet day: the lead and two waves, and nothing after the tiles.
  few: (() => {
    const { more: _more, ...rest } = mosaic("few", { stories: STORIES.slice(0, 2) });
    return rest;
  })(),
  // One wave and no earlier run: the lead and the form.
  first: (() => {
    const { more: _more, editions: _editions, ...rest } = mosaic("first", { stories: [] });
    return rest;
  })(),
  // After a post, the form's answer in its tile.
  sent: mosaic("sent", {
    subscribe: {
      id: "mosaic-sent",
      ...FORM,
      answer: {
        kind: "sent",
        title: "Check your inbox.",
        text: "We sent a link to reader@example.com. Open it within 48 hours to confirm.",
        again: { href: "/", text: "Use a different address" },
      },
    },
  }),
  long: mosaic("long", {
    lead: {
      ...mosaic("x").lead,
      title: {
        text: "Chipmaker’s board, after an extraordinary all-night meeting, rules out any return of its founder as chief executive and names an interim successor from outside",
        lang: "en",
      },
    },
    stories: STORIES.map((s) => ({
      ...s,
      title: {
        text: `${s.title.text}, and what regulators on three continents said about it afterwards`,
        lang: "en",
      },
    })),
  }),
  zh: mosaic("zh", {
    name: "头版",
    lead: {
      ...story(
        "chipmaker-ceo",
        "芯片厂董事会排除创始人回归 CEO 的可能",
        196,
        "up",
        "涨 63%",
        6,
        31,
        "zh",
      ),
      meta: "6 个独立来源，31 条回波",
      flag: "头条",
      kicker: "14:00 版此刻最高的浪",
      heightLabel: "浪高，24 小时内涨 63%",
    },
    stories: [
      {
        ...story(
          "ag-sues-agents",
          "州检察长就 80 起失控智能体事件起诉一家 AI 实验室",
          181,
          "new",
          "新成",
          6,
          22,
          "zh",
        ),
        meta: "6 个独立来源，22 条回波",
      },
      {
        ...story(
          "six-banks-offline",
          "美国六家银行同一个下午相继宕机",
          171,
          "new",
          "新成",
          5,
          19,
          "zh",
        ),
        meta: "5 个独立来源，19 条回波",
      },
      {
        ...story(
          "oss-hacking-tool",
          "安全机构就一款开源 AI 黑客工具发出警告",
          151,
          "new",
          "新成",
          4,
          12,
          "zh",
        ),
        meta: "4 个独立来源，12 条回波",
      },
      {
        ...story(
          "flagship-benchmarks",
          "新旗舰模型的跑分与争议持续发酵",
          144,
          "up",
          "涨 18%",
          4,
          12,
          "zh",
        ),
        meta: "4 个独立来源，12 条回波",
      },
      {
        ...story(
          "black-friday",
          "黑五假折扣：351 个优惠中 29% 并不省钱",
          131,
          "new",
          "新成",
          4,
          12,
          "zh",
        ),
        meta: "4 个独立来源，12 条回波",
      },
      story(
        "open-weights-quarter-price",
        "开放权重模型发布，定价只有旗舰的四分之一",
        126,
        "new",
        "新成",
        4,
        12,
        "zh",
      ),
      story(
        "agent-wallets",
        "助手钱包：让智能体自己付款的三种方案",
        124,
        "fading",
        "降 22%",
        4,
        12,
        "zh",
      ),
      story("cloud-agent-ban", "两家云厂商禁止智能体代订资源", 99, "fading", "降 21%", 4, 12, "zh"),
      story("super-agent-week", "超级智能体发布会后的第一周", 80, "fading", "降 21%", 4, 12, "zh"),
    ],
    subscribe: {
      id: "mosaic-zh",
      ...FORM,
      label: "新成的浪，寄到你的邮箱",
      button: "订阅",
      art: "海鸥浪尖叼着一封信",
      privacy: { href: "/privacy", text: "隐私" },
    },
    editions: {
      title: "更早的版",
      papers: [
        { href: "/edition/20261119T0400", time: "13:00", label: "打开 13:00 版，15 浪" },
        { href: "/edition/20261119T0300", time: "12:00", label: "打开 12:00 版，15 浪" },
        { href: "/edition/20261119T0200", time: "11:00", label: "打开 11:00 版，14 浪" },
      ],
      next: {
        ...NEXT,
        name: "下一版：",
        inMinutes: "{minutes}分后",
        inHours: "{hours}小时后",
        inHoursMinutes: "{hours}小时{minutes}分后",
        due: "即将到点",
      },
      all: { href: "/edition/20261119T0500#newsstand", text: "全部各版" },
    },
    more: {
      title: "还有 3 个浪",
      note: "按浪高排，从第 11 名起。",
      rows: [
        story("inference-outage", "上游推理服务故障的复盘报告", 68, "fading", "降 9%", 4, 12, "zh"),
        story(
          "robotaxi-two-cities",
          "无人出租车许可扩到另外两座城市",
          63,
          "new",
          "新成",
          4,
          12,
          "zh",
        ),
        story(
          "small-models-on-device",
          "小模型在端侧跑通长上下文",
          61,
          "up",
          "涨 12%",
          4,
          12,
          "zh",
        ),
      ],
      all: { href: "/waves", text: "看完整排名" },
    },
  }),
  ja: mosaic("ja", {
    name: "一面",
    lead: {
      ...story(
        "chipmaker-ceo",
        "半導体メーカー取締役会、創業者の CEO 復帰を否定",
        196,
        "up",
        "63% 上昇",
        6,
        31,
        "ja",
      ),
      meta: "独立したソース 6、エコー 31",
      flag: "トップ",
      kicker: "14:00 版でいちばん高い波",
      heightLabel: "波高、24 時間で 63% 上昇",
    },
    stories: STORIES.slice(0, 5).map((s, i) => ({
      ...s,
      title: {
        text: [
          "州司法長官、暴走エージェント 80 件で AI 研究所を提訴",
          "米国の銀行 6 行が同じ午後に相次いで停止",
          "セキュリティ機関、オープンソースの AI ハッキングツールに警告",
          "新しい旗艦モデルのベンチマークと論争が続く",
          "ブラックフライデー：351 件の値引きの 29% は得にならない",
        ][i] as string,
        lang: "ja",
      },
    })),
  }),
});
