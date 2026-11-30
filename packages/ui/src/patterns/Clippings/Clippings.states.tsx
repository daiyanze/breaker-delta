/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import type { SourceKind } from "../SourceTile/SourceTile.tsx";
import { Clippings, type ClippingsItem, type ClippingsProps } from "./Clippings.tsx";

type Words = { seen: string; started: string; later: string; names?: readonly string[] };
const EN_WORDS: Words = {
  seen: "First seen Nov 12, ",
  started: "Source where the story started",
  later: "Source that picked it up later",
};

// Boards 03 and 04's six clippings, then three of the ones the button opens.
const CLIPS: readonly [string, SourceKind, boolean, string, string, number?][] = [
  ["Hacker News", "forum", true, "Chipmaker board moves to oust its founder", "16:40", 9],
  [
    "X key accounts",
    "account",
    true,
    "Board meeting tonight on the chief executive, sources say",
    "17:05",
    6,
  ],
  ["Tech press group", "press", false, "Founder is out as chief executive", "19:30", 7],
  ["News search", "search", false, "Inside the boardroom fight", "20:10", 4],
  ["Reddit", "forum", false, "Is the founder really out?", "21:00", 3],
  ["Newsletter group", "mail", false, "Board will not bring the founder back", "21:40", 2],
  ["Hacker News", "forum", true, "Founder ousted as chipmaker CEO", "17:17"],
  ["X key accounts", "account", true, "Petition passes 180,000 signatures", "17:42"],
  ["Tech press group", "press", false, "Allies lobby for the founder’s return", "20:30"],
];
const SCREEN = 6;

function clips(words: Words, count: (n: number) => string): ClippingsItem[] {
  return CLIPS.map(([name, kind, started, text, time, n], k) => ({
    id: String(k),
    href: `https://news.example/item/${k}`,
    source: {
      name,
      kind,
      ...(started
        ? { fill: "solid", label: words.started }
        : { fill: "outline", label: words.later }),
    },
    title: { lang: "en", text },
    seen: { at: `2026-11-12T${time}:00+09:00`, text: `${words.seen}${time}` },
    ...(n === undefined ? {} : { count: count(n) }),
  }));
}

const parts = (items: readonly ClippingsItem[], all: string, fewer: string) => ({
  items: items.slice(0, SCREEN),
  rest: { items: items.slice(SCREEN), all, fewer },
});

const english = clips(EN_WORDS, (n) => `${n} echoes`);
const EN: ClippingsProps = {
  id: "clippings",
  name: "The clippings",
  note: "31 echoes from 6 independent sources. Outlets in the same feed group count as one source. Headlines are the originals, never rewritten.",
  legend: { solid: "where the story started", outline: "picked it up later" },
  ...parts(english, "Read all 31 echoes", "Show fewer echoes"),
};
const { rest: _rest, ...few } = EN;

const long = (item: ClippingsItem): ClippingsItem => ({
  ...item,
  source: { ...item.source, name: "Official blogs of the model labs and their engineering teams" },
  title: {
    lang: "en",
    text: "https://example.com/a/very/long/address/with/no/space/in/it/at/all?and=a&query=too, says a headline that then goes on for longer than any headline on the boards",
  },
});

// Board 03's band, closed and opened; a single echo, with nothing to open;
// long text, which sets the columns' balance; and each language's own text
// around the sources' own headlines.
export default states(Clippings, {
  default: EN,
  open: { ...EN, open: true },
  one: {
    ...few,
    note: "1 echo from 1 independent source. Outlets in the same feed group count as one source. Headlines are the originals, never rewritten.",
    legend: { solid: "where the story started" },
    items: english.slice(0, 1).map((i) => ({ ...i, count: "1 echo" })),
  },
  long: {
    ...EN,
    ...parts(
      english.map((i, k) => (k % 2 === 0 ? long(i) : i)),
      "Read all 31415 echoes, every one of them, in the words their sources used",
      "Show fewer echoes",
    ),
  },
  zh: {
    ...EN,
    name: "剪报",
    note: "来自 6 个独立来源的 31 条回波。同一订阅组的媒体算作一个来源。标题均为原文，从不改写。",
    legend: { solid: "故事开始的来源", outline: "后来跟进的来源" },
    ...parts(
      clips(
        { seen: "首次出现于 11月12日 ", started: "故事开始的来源", later: "后来跟进的来源" },
        (n) => `${n} 条回波`,
      ),
      "阅读全部 31 条回波",
      "收起回波",
    ),
  },
  ja: {
    ...EN,
    name: "切り抜き",
    note: "独立した情報源 6 からのエコー 31。同じフィード群の媒体は 1 つの情報源として数えます。見出しは原文のままで、書き換えません。",
    legend: { solid: "話が始まった情報源", outline: "後から取り上げた情報源" },
    ...parts(
      clips(
        { seen: "初出 11月12日 ", started: "話が始まった情報源", later: "後から取り上げた情報源" },
        (n) => `エコー ${n}`,
      ),
      "31 のエコーをすべて読む",
      "エコーの表示を減らす",
    ),
  },
});
