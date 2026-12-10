/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import { WaveEchoes, type WaveEchoesProps, type WaveEchoRow } from "./WaveEchoes.tsx";

// Sample data from board 13 and the `busy` fixture set. How many rows there
// are sets whether the list folds; no row is a layout of its own; the rail's
// and the rows' text set the wrapping, so long text and each language are
// states (ADR 0020, section 12).

const row = (
  id: string,
  name: string,
  kind: WaveEchoRow["source"]["kind"],
  time: string,
  title: string,
  wave: string,
  height: number,
): WaveEchoRow => ({
  id,
  href: `/topic/${id}`,
  source: { name, kind },
  time,
  title: { text: title, lang: "en" },
  wave,
  height,
});

const ROWS: readonly WaveEchoRow[] = [
  row(
    "e41094",
    "Hacker News",
    "forum",
    "13:40",
    "Board will not bring the founder back",
    "part of Founder CEO ousted",
    196,
  ),
  row(
    "e41095",
    "Tech press",
    "press",
    "13:22",
    "Regulators ask six banks for outage timelines",
    "part of Six banks offline",
    171,
  ),
  row(
    "e41096",
    "News search",
    "search",
    "12:58",
    "Attorney general’s complaint lists 80 incidents",
    "part of AI lab sued over agents",
    181,
  ),
  row(
    "e41097",
    "Bluesky key accounts",
    "account",
    "12:10",
    "Pricing page for the open-weights model goes live",
    "part of Open-weights model",
    126,
  ),
];

/** Seven rows: three past the first four. */
const MORE: readonly WaveEchoRow[] = [
  ...ROWS,
  row(
    "e41098",
    "GitHub trending",
    "code",
    "11:52",
    "The open-weights repository passes 20,000 stars",
    "part of Open-weights model",
    126,
  ),
  row(
    "e41099",
    "Lab blogs",
    "press",
    "11:05",
    "What the outage taught us about failover",
    "part of Six banks offline",
    171,
  ),
  row(
    "e41100",
    "Lobsters hottest",
    "forum",
    "10:31",
    "Reading the complaint’s technical appendix",
    "part of AI lab sued over agents",
    181,
  ),
];

const EN: Omit<WaveEchoesProps, "rows"> & Required<Pick<WaveEchoesProps, "more">> = {
  name: "Already in a wave",
  note: "43 of today’s echoes belong to a wave.",
  empty: "No echo of today is in a wave yet.",
  more: { href: "/echoes?rows=24#in-wave", label: "Show 20 more" },
};

const { more: _more, ...NO_MORE } = EN;

export default states(WaveEchoes, {
  default: { ...EN, rows: ROWS },
  // A press loaded the next batch: more rows than the first screen, and the
  // last batch's link (#517).
  loaded: {
    ...EN,
    rows: MORE,
    more: { href: "/echoes?rows=44#in-wave", label: "Show 3 more" },
  },
  // Every row shows: no link.
  all: { ...NO_MORE, rows: MORE },
  empty: { ...EN, rows: [] },
  long: {
    ...EN,
    name: "Already in a wave, from every source group that reported today",
    note: "43 of today’s echoes belong to a wave, from every source group that reported in the last scan of the day.",
    rows: ROWS.map((r) => ({
      ...r,
      source: { ...r.source, name: `${r.source.name} and every account it follows` },
      title: {
        ...r.title,
        text: `${r.title.text}, averyveryverylongrepositorynamewithoutasinglespace included`,
      },
      wave: `${r.wave} after the board met overnight and the founder’s allies resigned`,
    })),
  },
  zh: {
    name: "已在浪中",
    note: "今天的回波中有 43 条属于某个浪。",
    empty: "今天还没有回波进入浪中。",
    more: { href: "/zh/echoes?rows=24#in-wave", label: "再显示 20 条" },
    rows: ROWS.map((r, i) => ({
      ...r,
      wave: [
        "属于「创始人 CEO 出局」",
        "属于「六家银行停摆」",
        "属于「AI 实验室被起诉」",
        "属于「开放权重模型」",
      ][i] as string,
    })),
  },
  ja: {
    name: "すでに波の中",
    note: "今日のエコーのうち 43 件が波に入っています。",
    empty: "今日のエコーで波に入ったものはまだありません。",
    more: { href: "/ja/echoes?rows=24#in-wave", label: "さらに 20 件を表示" },
    rows: ROWS.map((r, i) => ({
      ...r,
      wave: [
        "「創業者 CEO 解任」の一部",
        "「6 行が停止」の一部",
        "「AI ラボ提訴」の一部",
        "「オープンウェイトモデル」の一部",
      ][i] as string,
    })),
  },
});
