/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import newsImageStates from "../NewsImage/NewsImage.states.tsx";
import { type PublishedSummary, WhatHappened, type WhatHappenedProps } from "./WhatHappened.tsx";

// Board 03's summary, board 51's four other states, and each language with
// its own sample text: the drop cap is a Han character in Chinese and
// Japanese, whose box is not a Latin letter's.
const ABOUT = { href: "/about#who", text: "How Breaker Delta works" };
const en = (text: string) => ({ lang: "en", text });

const EARLIER: NonNullable<PublishedSummary["earlier"]> = {
  name: "Earlier versions of this summary (2)",
  versions: [
    {
      version: 2,
      text: "Version 2, Nov 16 at 09:00.",
      reason: en("Five new echoes."),
      corrected: "Corrected once.",
    },
    {
      version: 1,
      text: "Version 1, Nov 12 at 18:00.",
      reason: en("Written when the wave formed."),
    },
  ],
};

const BOARD: PublishedSummary = {
  kind: "published",
  labels: [],
  corrections: [
    {
      id: "k201",
      title: "Correction, Nov 18 at 09:30",
      text: en("Version 2 gave the petition count as “250,000”. It should be “more than 180,000”."),
      kept: "The original text is kept and this correction stands.",
    },
  ],
  body: en(
    "The board of a major chipmaker has ruled out bringing its founder back as chief executive, two outlets report, citing people familiar with the matter. The board is instead focused on an outside review of his conduct. That contradicts a weekend report that allies were lobbying for his return. A petition calling for his reinstatement has passed 180,000 signatures.",
  ),
  version: "Version 3, updated Nov 19 at 14:08.",
  reason: en("A sixth independent source arrived."),
  model: {
    text: "A model wrote this summary. Code decided that this is a wave and computed its height and rank.",
    link: ABOUT,
  },
  earlier: EARLIER,
};

/** A first version: no correction and no earlier version. */
const FIRST: PublishedSummary = {
  kind: "published",
  labels: [],
  corrections: [],
  body: BOARD.body,
  version: "Version 1, written Nov 19 at 10:06.",
  reason: en("Written when the wave formed."),
  model: BOARD.model,
};

const UNVERIFIED = { kind: "unverified", text: "Unverified" } as const;
const UNREAD = { kind: "unread", text: "Source text not read" } as const;
const CAUTION = "We could not confirm this with enough first-hand sources.";
const BASIS =
  "This summary rests on the sources' own titles and descriptions only; their articles were not read.";

const DEFAULT: WhatHappenedProps = {
  id: "summary",
  name: "What happened",
  note: "Written by a model from this topic's echoes.",
  also: [
    "Also in ",
    { href: "/zh/topic/chipmaker", lang: "zh", text: "中文" },
    " and ",
    { href: "/ja/topic/chipmaker", lang: "ja", text: "日本語" },
    ".",
  ],
  summary: BOARD,
};

/** A news image from `NewsImage`'s states (drawn for the project, never a real one). */
function imageOf(name: string): Pick<WhatHappenedProps, "image"> {
  const image = newsImageStates.states[name];
  return image === undefined ? {} : { image };
}

export default states(WhatHappened, {
  default: DEFAULT,
  // News images on (ADR 0031): the publisher's image in the rail, over the links.
  image: { ...DEFAULT, ...imageOf("default") },
  // No image for this wave: its own picture.
  picture: { ...DEFAULT, ...imageOf("art") },
  open: { ...DEFAULT, summary: { ...BOARD, earlier: { ...EARLIER, open: true } } },
  unverified: {
    ...DEFAULT,
    summary: {
      ...FIRST,
      labels: [UNVERIFIED],
      caution: CAUTION,
      body: en(
        "Two outlets report that the chipmaker’s board has decided not to bring back its founder as chief executive. The company has not commented. Neither report names its source.",
      ),
    },
  },
  unread: {
    ...DEFAULT,
    summary: {
      ...FIRST,
      labels: [UNREAD],
      basis: BASIS,
      body: en(
        "Six regional banks reported outages on the same afternoon. The descriptions published with the links point to a shared software vendor.",
      ),
    },
  },
  both: {
    ...DEFAULT,
    summary: { ...FIRST, labels: [UNVERIFIED, UNREAD], caution: CAUTION, basis: BASIS },
  },
  short: {
    ...DEFAULT,
    summary: { ...FIRST, body: en("Quiet.") },
  },
  withdrawn: {
    id: "summary",
    name: "What happened",
    summary: {
      kind: "withdrawn",
      lead: "We withdrew this summary on Nov 14 at 10:20.",
      text: en(
        "It named the wrong company. A corrected summary will appear here when one is written.",
      ),
    },
  },
  none: {
    id: "summary",
    name: "What happened",
    summary: {
      kind: "none",
      lead: "No summary yet.",
      text: en(
        "This became a wave on Nov 19 at 14:00. The summary is written on the next run, about Nov 19 at 15:00.",
      ),
    },
  },
  long: {
    ...DEFAULT,
    summary: {
      ...BOARD,
      labels: [UNVERIFIED, UNREAD].map((l) => ({
        ...l,
        text: `${l.text}, and a label that goes on for longer than any phone is wide`,
      })),
      caution: CAUTION,
      basis: BASIS,
      corrections: [
        ...BOARD.corrections,
        {
          id: "k2",
          title:
            "Correction, Donaudampfschifffahrtselektrizitätenhauptbetriebswerkbauunterbeamtengesellschaft",
          text: en(
            "The name is Donaudampfschifffahrtselektrizitätenhauptbetriebswerkbauunterbeamtengesellschaft.",
          ),
          kept: "The original text is kept and this correction stands.",
        },
      ],
      body: en(
        `Donaudampfschifffahrtselektrizitätenhauptbetriebswerkbauunterbeamtengesellschaft said so. ${BOARD.body.text} ${BOARD.body.text}`,
      ),
      earlier: {
        name: "Earlier versions of this summary (128), more of them than anyone will ever want to read",
        versions: [
          {
            version: 127,
            text: "Version 127, Nov 16 at 09:00.",
            reason: en(
              "Donaudampfschifffahrtselektrizitätenhauptbetriebswerkbauunterbeamtengesellschaft.",
            ),
            corrected: "Corrected 12 times.",
          },
        ],
        open: true,
      },
    },
  },
  "long-word": {
    ...DEFAULT,
    summary: {
      ...FIRST,
      body: en(
        `Donaudampfschifffahrtselektrizitätenhauptbetriebswerkbauunterbeamtengesellschaft said so. ${BOARD.body.text}`,
      ),
    },
  },
  zh: {
    id: "summary",
    name: "发生了什么",
    note: "由模型根据这个话题的回波写成。",
    also: [
      "另见 ",
      { href: "/topic/chipmaker", lang: "en", text: "English" },
      " 和 ",
      { href: "/ja/topic/chipmaker", lang: "ja", text: "日本語" },
      " 版。",
    ],
    summary: {
      kind: "published",
      labels: [{ kind: "unread", text: "未读原文" }],
      corrections: [
        {
          id: "k201",
          title: "更正，11月18日 09:30",
          text: { lang: "zh", text: "第 2 版把请愿人数写成了“25 万”，应为“超过 18 万”。" },
          kept: "原文保留，更正并列存在。",
        },
      ],
      body: {
        lang: "zh",
        text: "据两家媒体援引知情人士报道，一家大型芯片厂的董事会已排除让创始人重新出任首席执行官的可能。董事会转而关注对其行为的外部审查。这与周末有关其盟友正在游说他回归的报道相矛盾。要求他复职的请愿签名已超过 18 万。",
      },
      version: "第 3 版，更新于 11月19日 14:08。",
      reason: { lang: "zh", text: "第六个独立来源到达。" },
      basis: "这段摘要只依据来源自己的标题和简介写成，没有读原文。",
      model: {
        text: "这段摘要由模型撰写。是否成浪、浪高和名次由代码判定。",
        link: { href: "/zh/about#who", text: "Breaker Delta 如何运作" },
      },
      earlier: {
        name: "这段摘要的早先版本（1）",
        versions: [
          {
            version: 2,
            text: "第 2 版，11月16日 09:00。",
            reason: { lang: "zh", text: "新增五条回波。" },
            corrected: "更正过 1 次。",
          },
        ],
      },
    },
  },
  ja: {
    id: "summary",
    name: "何が起きたか",
    note: "この話題のエコーをもとにモデルが書いたものです。",
    also: [
      "ほかに ",
      { href: "/topic/chipmaker", lang: "en", text: "English" },
      " と ",
      { href: "/zh/topic/chipmaker", lang: "zh", text: "中文" },
      " で読めます。",
    ],
    summary: {
      kind: "published",
      labels: [],
      corrections: [
        {
          id: "k201",
          title: "訂正、11月18日 09:30",
          text: {
            lang: "ja",
            text: "第 2 版で署名数を「25 万」としていたが、正しくは「18 万以上」。",
          },
          kept: "元の文は残し、この訂正を併記します。",
        },
      ],
      body: {
        lang: "ja",
        text: "大手半導体メーカーの取締役会は、創業者を CEO に戻す可能性を否定したと、関係者の話として 2 つのメディアが報じた。取締役会はむしろ創業者の行動に関する外部調査に注力している。これは、支持者が復帰を働きかけているとした週末の報道と食い違う。復職を求める署名は 18 万筆を超えた。",
      },
      version: "第 3 版、11月19日 14:08 更新。",
      reason: { lang: "ja", text: "6 つ目の独立した情報源が加わった。" },
      model: {
        text: "この要約はモデルが書きました。波であるかどうか、波高、順位はコードが決めています。",
        link: { href: "/ja/about#who", text: "Breaker Delta の仕組み" },
      },
      earlier: {
        name: "この要約の以前の版（1）",
        versions: [
          {
            version: 2,
            text: "第 2 版、11月16日 09:00。",
            reason: { lang: "ja", text: "新しいエコーが 5 件。" },
            corrected: "訂正 1 回。",
          },
        ],
      },
    },
  },
});
