/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import { ChangeRow, type ChangeRowProps } from "./ChangeRow.tsx";

// Sample data from boards 11 and 12: one state per kind, since each tag is
// drawn differently; a row without detail; long text; and each language's
// own text (ADR 0020, section 12).

const en = (text: string) => ({ text, lang: "en" });
const topic = (text: string, slug: string) => ({ ...en(text), href: `/topic/${slug}` });
const at = (time: string) => ({ text: time, at: `2026-11-19T${time}:00+09:00` });

const row = (
  kind: ChangeRowProps["kind"],
  tag: string,
  title: string,
  detail: string,
  time: string,
): ChangeRowProps => ({
  kind,
  tag,
  title: topic(title, "sample"),
  detail: en(detail),
  time: at(time),
});

export default states(ChangeRow, {
  wave_formed: row(
    "wave_formed",
    "New wave",
    "Open-weights model ships at a quarter of flagship pricing",
    "A third independent source picked it up.",
    "14:02",
  ),
  wave_rising: row(
    "wave_rising",
    "Rising fast",
    "Chipmaker board rules out bringing back its founder CEO",
    "Up from 120 to 196 in 24 hours.",
    "14:00",
  ),
  summary_updated: row(
    "summary_updated",
    "Summary updated",
    "Chipmaker board rules out bringing back its founder CEO",
    "Version 3, after a sixth independent source.",
    "14:00",
  ),
  corrected: row(
    "corrected",
    "Correction",
    "Six US banks go offline on the same afternoon",
    "The outage report count now reads “more than 500”.",
    "12:05",
  ),
  withdrawn: row(
    "withdrawn",
    "Withdrawn",
    "Retailer recalls a browser extension after a data leak",
    "We withdrew the summary: it named the wrong company.",
    "12:03",
  ),
  verdict: row(
    "verdict",
    "Verdict in",
    "State sues an AI lab over training data",
    "Our call was a hit. Ruled by the desk on Nov 20.",
    "12:01",
  ),
  went_flat: row(
    "went_flat",
    "Went flat",
    "Smart glasses teardown",
    "Left the front page after 7 quiet days. Its page stays.",
    "14:00",
  ),
  "no-detail": {
    kind: "wave_formed",
    tag: "New wave",
    title: topic("Black Friday decoy discounts: 29% of 351 deals saved nothing", "decoy"),
    time: at("11:00"),
  },
  long: row(
    "summary_updated",
    "Summary updated after the desk read a sixth independent source",
    "Chipmaker board rules out bringing back its founder CEO after an internationalisation dispute that ran for three weeks",
    "Version 3, after a sixth independent source: https://example.com/a-very-long-path-without-a-single-space-in-it-at-all",
    "23:59",
  ),
  zh: {
    kind: "corrected",
    tag: "更正",
    title: { text: "美国六家银行同一个下午相继下线", lang: "zh", href: "/zh/topic/six-banks" },
    detail: { text: "故障报告数现在写作“超过 500”。", lang: "zh" },
    time: at("12:05"),
  },
  ja: {
    kind: "went_flat",
    tag: "凪になる",
    title: { text: "スマートグラスの分解レポート", lang: "ja", href: "/ja/topic/glasses" },
    detail: { text: "静かな 7 日を経て一面から外れた。ページは残る。", lang: "ja" },
    time: at("14:00"),
  },
});
