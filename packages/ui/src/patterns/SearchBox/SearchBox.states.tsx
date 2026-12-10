/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import { SearchBox, type SearchBoxProps } from "./SearchBox.tsx";

const filters = (q: string, counts: readonly [number, number, number]) => ({
  label: "Filter",
  items: [
    { href: `/search?q=${q}`, label: "Everything", current: true },
    { href: `/search?q=${q}&in=waves`, label: `Waves, ${counts[0]}`, current: false },
    { href: `/search?q=${q}&in=echoes`, label: `Echoes, ${counts[1]}`, current: false },
    { href: `/search?q=${q}&in=sources`, label: `Sources, ${counts[2]}`, current: false },
  ],
});

// Board 26's header.
const EN: SearchBoxProps = {
  action: "/search",
  label: "Search headlines, summaries and source names",
  query: "chipmaker",
  button: "Search",
  summary:
    "3 waves, 31 echoes and 1 source mention “chipmaker”. Echo headlines are searched exactly as their sources published them.",
  filters: filters("chipmaker", [3, 31, 1]),
};

export default states(SearchBox, {
  default: EN,
  // The page before a search: the box alone.
  blank: { action: "/search", label: EN.label, query: "", button: EN.button },
  // Board 28: nothing found, so no sentence and no filters here.
  none: { action: "/search", label: EN.label, query: "quantum toaster", button: EN.button },
  long: {
    ...EN,
    query: "Donaudampfschifffahrtselektrizitätenhauptbetriebswerkbauunterbeamtengesellschaft",
    summary:
      "1204 waves, 31415 echoes and 12 sources mention “Donaudampfschifffahrtselektrizitätenhauptbetriebswerkbauunterbeamtengesellschaft”. Echo headlines are searched exactly as their sources published them.",
    filters: filters("x", [1204, 31415, 12]),
  },
  zh: {
    action: "/zh/search",
    label: "搜索标题、摘要和来源名称",
    query: "芯片厂商",
    button: "搜索",
    summary: "3 个浪、31 条回波和 1 个来源提到“芯片厂商”。回波标题按来源发布时的原文搜索。",
    filters: {
      label: "筛选",
      items: [
        { href: "/zh/search?q=x", label: "全部", current: true },
        { href: "/zh/search?q=x&in=waves", label: "浪，3", current: false },
        { href: "/zh/search?q=x&in=echoes", label: "回波，31", current: false },
        { href: "/zh/search?q=x&in=sources", label: "来源，1", current: false },
      ],
    },
  },
  ja: {
    action: "/ja/search",
    label: "見出し・要約・ソース名を検索",
    query: "半導体メーカー",
    button: "検索",
    summary:
      "「半導体メーカー」を含むのは波 3 件、エコー 31 件、ソース 1 件。エコーの見出しはソースが公開したままの言葉で検索します。",
    filters: {
      label: "絞り込み",
      items: [
        { href: "/ja/search?q=x", label: "すべて", current: true },
        { href: "/ja/search?q=x&in=waves", label: "波、3", current: false },
        { href: "/ja/search?q=x&in=echoes", label: "エコー、31", current: false },
        { href: "/ja/search?q=x&in=sources", label: "ソース、1", current: false },
      ],
    },
  },
});
