/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import { SearchResults, type SearchResultsProps, type SearchSection } from "./SearchResults.tsx";

/** The marks of every place `word` is in `text`, case aside, as the query layer gives them. */
const marked = (text: string, word: string, lang = "en") => {
  const marks: { start: number; end: number }[] = [];
  const hay = text.toLowerCase();
  for (let at = hay.indexOf(word); at >= 0; at = hay.indexOf(word, at + word.length)) {
    marks.push({ start: at, end: at + word.length });
  }
  return { text, lang, marks };
};

// Board 26's sample: "chipmaker".
const WAVES: SearchSection = {
  id: "waves",
  name: "Waves",
  note: "Stories two or more independent sources carried. Waves that are up come first, tallest on top; flat ones follow.",
  empty: "No wave mentions it.",
  rows: [
    {
      kind: "wave",
      href: "/topic/founder-ceo-ousted",
      title: marked("Chipmaker board rules out bringing back its founder CEO", "chipmaker"),
      meta: "Up now. Formed Nov 13. 6 sources, 31 echoes.",
      state: "up",
      height: 196,
      formedToday: false,
    },
    {
      kind: "wave",
      href: "/topic/export-rules-second-chipmaker",
      title: marked("Export rules tighten for a second chipmaker", "chipmaker"),
      meta: "Up now. Formed today at 09:00. 3 sources, 8 echoes.",
      state: "up",
      height: 88,
      formedToday: true,
    },
    {
      kind: "wave",
      href: "/topic/arizona-plant-delayed",
      title: marked("Chipmaker delays its Arizona plant by a year", "chipmaker"),
      meta: "Went flat on Nov 12. Peaked at 142. Verdict due Nov 26.",
      state: "flat",
      tag: "Went flat",
    },
  ],
};

const ECHOES: SearchSection = {
  id: "echoes",
  name: "Echoes",
  note: "Single items from single sources, newest first. The last 14 days are searched.",
  empty: "No echo mentions it.",
  rows: [
    {
      kind: "echo",
      href: "https://news.example.com/item?id=1",
      source: { name: "Hacker News", kind: "forum" },
      title: marked("Board will not bring the founder back at chipmaker", "chipmaker"),
      meta: "Today, 13:40, part of Founder CEO ousted",
    },
    {
      kind: "echo",
      href: "https://press.example.com/chipmaker-shares",
      source: { name: "Tech press group", kind: "press" },
      title: marked("Chipmaker shares slide after board statement", "chipmaker"),
      meta: "Today, 11:05, part of Founder CEO ousted",
    },
    {
      kind: "echo",
      href: "https://letters.example.com/five-charts",
      source: { name: "Newsletters", kind: "mail" },
      title: { text: "Chip export rules, explained in five charts", lang: "en", marks: [] },
      meta: "Today, 08:00, seeks a second source",
    },
  ],
  more: { href: "/search?q=chipmaker&in=echoes", text: "Show 28 more echoes" },
};

const SOURCES: SearchSection = {
  id: "sources",
  name: "Sources",
  note: "Source groups whose name or description matches.",
  empty: "No source mentions it.",
  rows: [
    {
      kind: "source",
      href: "/sources/tech-press",
      name: { text: "Tech press group", marks: [] },
      sourceKind: "press",
      text: marked(
        "15 outlets, counted as one source. Covers chipmakers, devices and cloud.",
        "chipmaker",
      ),
      meta: "Last scanned at 14:00. 52 echoes today.",
    },
  ],
};

const EN: SearchResultsProps = { sections: [WAVES, ECHOES, SOURCES] };

const { more: _more, ...ECHOES_ALL } = ECHOES;

const LONG_WORD =
  "Donaudampfschifffahrtselektrizitätenhauptbetriebswerkbauunterbeamtengesellschaft";

export default states(SearchResults, {
  default: EN,
  // A filter: one section, every row, and the note that more matched than are listed.
  echoes: {
    sections: [
      {
        ...ECHOES_ALL,
        rows: [...ECHOES.rows, ...ECHOES.rows.map((r) => ({ ...r, href: `${r.href}&2` }))],
        after: "The newest 6 of 31 are listed.",
      },
    ],
  },
  // A filter with nothing in it.
  empty: { sections: [{ ...SOURCES, rows: [] }] },
  long: {
    sections: [
      {
        ...WAVES,
        rows: WAVES.rows.map((r) => ({
          ...r,
          title: marked(`${LONG_WORD} and eleven other chipmakers announce a merger`, "chipmaker"),
          ...(r.kind === "wave" && r.state === "up" ? { height: r.height + 1000 } : {}),
        })),
      },
      {
        ...ECHOES,
        rows: ECHOES.rows.map((r) =>
          r.kind === "echo"
            ? {
                ...r,
                source: { ...r.source, name: `${LONG_WORD} community forum` },
                title: marked(`${LONG_WORD} chipmaker`, "chipmaker"),
              }
            : r,
        ),
      },
      {
        ...SOURCES,
        rows: [
          {
            kind: "source",
            href: "/sources/long",
            name: marked(`${LONG_WORD} chipmaker watch`, "chipmaker"),
            sourceKind: "press",
            text: marked(`${LONG_WORD}, chipmaker after chipmaker.`, "chipmaker"),
            meta: "Not scanned yet.",
          },
        ],
      },
    ],
  },
  zh: {
    sections: [
      {
        ...WAVES,
        name: "浪",
        note: "两个以上独立来源报道过的故事。还在涨的浪在前，高的在上；已经平息的在后。",
        rows: [
          {
            kind: "wave",
            href: "/zh/topic/founder-ceo-ousted",
            title: marked("芯片厂商董事会排除让创始人回归", "芯片厂商", "zh"),
            meta: "正在涨。11 月 13 日成浪。6 个来源，31 条回波。",
            state: "up",
            height: 196,
            formedToday: false,
          },
          {
            kind: "wave",
            href: "/zh/topic/arizona-plant-delayed",
            title: marked("芯片厂商亚利桑那工厂推迟一年", "芯片厂商", "zh"),
            meta: "11 月 12 日平息。最高 142。11 月 26 日判定。",
            state: "flat",
            tag: "已平息",
          },
        ],
      },
      {
        ...ECHOES,
        name: "回波",
        note: "单个来源的单条内容，最新的在前。只搜索最近 14 天。",
        rows: ECHOES.rows.slice(0, 2),
        more: { href: "/zh/search?q=chipmaker&in=echoes", text: "再显示 29 条回波" },
      },
    ],
  },
  ja: {
    sections: [
      {
        ...WAVES,
        name: "波",
        note: "独立した二つ以上のソースが伝えた話。立っている波が先で高い順、凪になった波はその後。",
        rows: [
          {
            kind: "wave",
            href: "/ja/topic/founder-ceo-ousted",
            title: marked("半導体メーカーの取締役会、創業者の復帰を否定", "半導体メーカー", "ja"),
            meta: "上昇中。11 月 13 日に波に。ソース 6、エコー 31。",
            state: "up",
            height: 196,
            formedToday: false,
          },
          {
            kind: "wave",
            href: "/ja/topic/arizona-plant-delayed",
            title: marked("半導体メーカー、アリゾナ工場を 1 年延期", "半導体メーカー", "ja"),
            meta: "11 月 12 日に凪になった。最高 142。判定は 11 月 26 日。",
            state: "flat",
            tag: "凪になった",
          },
        ],
      },
      {
        ...ECHOES,
        name: "エコー",
        note: "一つのソースの一件ずつ、新しい順。直近 14 日を検索します。",
        rows: ECHOES.rows.slice(0, 2),
        more: { href: "/ja/search?q=chipmaker&in=echoes", text: "エコーをあと 29 件表示" },
      },
    ],
  },
});
