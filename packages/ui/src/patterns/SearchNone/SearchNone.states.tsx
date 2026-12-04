/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import { SearchNone, type SearchNoneProps } from "./SearchNone.tsx";

// Board 28.
const EN: SearchNoneProps = {
  title: "Nothing on the horizon for “quantum toaster”.",
  text: "No wave, echo or source from the last 14 days mentions it. Echo headlines are searched exactly as published, so one word or a company name usually works better than a phrase.",
  primary: { href: "/", text: "See the 16 waves up now" },
  secondary: { href: "/echoes", text: "Browse today’s 214 echoes" },
};

export default states(SearchNone, {
  default: EN,
  long: {
    ...EN,
    title:
      "Nothing on the horizon for “Donaudampfschifffahrtselektrizitätenhauptbetriebswerkbauunterbeamtengesellschaft”.",
    primary: { href: "/", text: "See the 1,204 waves up now" },
    secondary: { href: "/echoes", text: "Browse today’s 31,415 echoes" },
  },
  zh: {
    title: "“量子烤面包机”在海平线上毫无踪影。",
    text: "最近 14 天没有浪、回声或来源提到它。回声标题按原文搜索，所以一个词或公司名通常比一句话好用。",
    primary: { href: "/zh/", text: "查看此刻的 16 个浪" },
    secondary: { href: "/zh/echoes", text: "浏览今天的 214 条回声" },
  },
  ja: {
    title: "「量子トースター」は水平線のどこにも見えません。",
    text: "直近 14 日の波・エコー・情報源のどれにも出てきません。エコーの見出しは公開されたままの言葉で検索するので、文より一語や会社名のほうが見つかりやすくなります。",
    primary: { href: "/ja/", text: "いま立っている 16 の波を見る" },
    secondary: { href: "/ja/echoes", text: "今日のエコー 214 件を見る" },
  },
});
