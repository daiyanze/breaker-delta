/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import newsImageStates from "../NewsImage/NewsImage.states.tsx";
import { Clipping, type ClippingProps } from "./Clipping.tsx";

const EN: ClippingProps = {
  href: "https://news.example/item/1",
  source: {
    name: "Hacker News",
    fill: "solid",
    kind: "forum",
    label: "Source where the story started",
  },
  count: "9 echoes",
  title: { lang: "en", text: "Chipmaker board moves to oust its founder" },
  seen: { at: "2026-11-12T16:40:00+09:00", text: "First seen Nov 12, 16:40" },
};
const { count: _count, href: _href, ...plain } = EN;

// Board 03's first clipping; a source's later echo, which has no count; one
// with no address to link to; and the text its height depends on.
/** A thumbnail from `NewsImage`'s states, never a real news image. */
function thumbOf(name: string): Pick<ClippingProps, "thumb"> {
  const image = newsImageStates.states[name]?.image;
  return image === undefined ? {} : { thumb: image };
}

export default states(Clipping, {
  default: EN,
  // News images on (ADR 0031): the echo's own image as a thumbnail (drawn for the project).
  thumb: { ...EN, ...thumbOf("default") },
  // A thumbnail that fails to load: a plain block.
  "thumb-broken": { ...EN, ...thumbOf("broken") },
  later: {
    ...plain,
    href: "https://news.example/item/2",
    source: {
      name: "Tech press group",
      fill: "outline",
      kind: "press",
      label: "Source that picked it up later",
    },
    title: { lang: "en", text: "Founder is out as chief executive" },
    seen: { at: "2026-11-12T19:30:00+09:00", text: "First seen Nov 12, 19:30" },
  },
  "no-link": plain,
  long: {
    ...EN,
    source: {
      ...EN.source,
      name: "Official blogs of the model labs and https://research.example.com/engineering/teams/a-page-with-a-very-long-address",
    },
    count: "1204 echoes",
    title: {
      lang: "en",
      text: "Donaudampfschifffahrtselektrizitätenhauptbetriebswerkbauunterbeamtengesellschaft https://example.com/a/very/long/address/with/no/space/in/it/at/all?and=a&query=too and eleven other companies announce a merger nobody expected, after a week in which every one of them had denied it",
    },
  },
  zh: {
    ...EN,
    source: { name: "科技媒体组", fill: "outline", kind: "press", label: "后来跟进的来源" },
    count: "7 条回波",
    title: { lang: "zh", text: "芯片制造商董事会排除创始人回任首席执行官的可能" },
    seen: { at: "2026-11-12T19:30:00+09:00", text: "首次出现于11月12日 19:30" },
  },
  ja: {
    ...EN,
    source: {
      name: "テック系メディア",
      fill: "outline",
      kind: "press",
      label: "後から取り上げた情報源",
    },
    count: "エコー 7",
    title: { lang: "ja", text: "半導体メーカーの取締役会、創業者の最高経営責任者復帰を否定" },
    seen: { at: "2026-11-12T19:30:00+09:00", text: "初出 11月12日 19:30" },
  },
});
