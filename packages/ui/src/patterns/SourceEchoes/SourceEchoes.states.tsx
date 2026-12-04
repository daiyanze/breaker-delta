/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import { type SourceEcho, SourceEchoes, type SourceEchoesProps } from "./SourceEchoes.tsx";

// Board 22's echoes (the `busy` fixtures' official blogs), one with no
// address to link to, none at all, long text, and each language's own text
// (ADR 0020, section 12). The addresses are on `.example` hosts.

const en = (text: string) => ({ text, lang: "en" });
const at = (time: string) => ({ text: time, at: `2026-11-19T${time}:00+09:00` });
const SEEKS = "Seeks a second source";

const EN: SourceEchoesProps = {
  id: "today",
  name: "What it brought today",
  note: "Original headlines, newest first.",
  echoes: [
    {
      id: "e41098",
      href: "https://official-blogs.example/item/41098",
      seen: at("13:20"),
      title: en("Notes on giving agents a memory that survives restarts"),
      note: SEEKS,
    },
    {
      id: "e41090",
      href: "https://official-blogs.example/item/41090",
      seen: at("12:55"),
      title: en("A new interpretability result on small models"),
      note: SEEKS,
    },
    {
      id: "e41071",
      href: "https://official-blogs.example/item/41071",
      seen: at("11:02"),
      title: en("Pricing and limits for the open-weights model"),
      note: "Part of Open-weights model, 126",
    },
  ],
  empty: "Nothing from it today yet.",
};

const FIRST = EN.echoes[0] as SourceEcho;
const { href: _href, ...UNLINKED } = FIRST;

export default states(SourceEchoes, {
  default: EN,
  "no-link": { ...EN, echoes: [UNLINKED] },
  empty: { ...EN, echoes: [] },
  long: {
    ...EN,
    echoes: [
      {
        id: "e1",
        href: "https://official-blogs.example/item/1",
        seen: at("09:40"),
        title: en(
          "What we learned from a year of agent evaluations across forty internationalisation benchmarks and their maintainers",
        ),
        note: "Part of Lab releases a super-agent and a faster flash model, 1,204",
      },
      ...EN.echoes,
    ],
  },
  zh: {
    ...EN,
    name: "它今天带来了什么",
    note: "原文标题，从新到旧。",
    echoes: [
      { ...FIRST, note: "在等第二个来源" },
      {
        id: "zh1",
        href: "https://official-blogs.example/item/2",
        seen: at("12:30"),
        title: { text: "开源权重模型的价格和限制", lang: "zh" },
        note: "属于「开源权重模型」，126",
      },
    ],
  },
  ja: {
    ...EN,
    name: "今日届いたもの",
    note: "元の見出し、新しい順。",
    echoes: [
      { ...FIRST, note: "二つ目の情報源を待っています" },
      {
        id: "ja1",
        href: "https://official-blogs.example/item/3",
        seen: at("12:30"),
        title: { text: "オープンウェイトモデルの価格と制限", lang: "ja" },
        note: "「オープンウェイトモデル」の一部、126",
      },
    ],
  },
});
