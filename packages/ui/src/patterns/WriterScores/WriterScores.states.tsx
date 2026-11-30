/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import { WriterScores } from "./WriterScores.tsx";

const en = {
  id: "writers",
  name: "By summary writer",
  note: "Different models write summaries. They are scored apart, so a weak one cannot hide behind a strong one.",
  empty:
    "Every summary records its writer. Once verdicts land, each writer gets its own hit rate here.",
};

// Board 07's two writers; the ends of the bar and a writer with no rate yet;
// board 06, before any verdict; a long model name with no place to break;
// each language's own text (ADR 0020, section 12).
export default states(WriterScores, {
  default: {
    ...en,
    writers: [
      { name: "Provider 1 in the chain", detail: ", 24 summaries, 73% held up", percent: 73 },
      { name: "Fallback provider", detail: ", 4 summaries, 50% held up", percent: 50 },
    ],
  },
  ends: {
    ...en,
    writers: [
      { name: "free-primary", detail: ", 24 summaries, 100% held up", percent: 100 },
      { name: "paid-fallback", detail: ", 4 summaries, 0% held up", percent: 0 },
      { name: "trial", detail: ", 1 summary, no hit rate yet" },
    ],
  },
  empty: { ...en, writers: [] },
  long: {
    ...en,
    writers: [
      {
        name: "openrouter/example-lab/an-experimental-reasoning-model-480b-instruct-q4_k_m-2026-11-19-preview:free",
        detail: ", 1204 summaries, 73% held up",
        percent: 73,
      },
    ],
  },
  zh: {
    id: "writers",
    name: "按摘要写手",
    note: "摘要由不同的模型撰写。它们分开计分，弱的藏不到强的后面。",
    empty: "每条摘要都记录由谁写成。有结论之后，每个写手的命中率会列在这里。",
    writers: [
      { name: "free-primary", detail: "，24 条摘要，命中率 73%", percent: 73 },
      {
        name: "openrouter/example-lab/an-experimental-reasoning-model-480b-instruct:free",
        detail: "，4 条摘要，还没有命中率",
      },
    ],
  },
  ja: {
    id: "writers",
    name: "要約の書き手別",
    note: "要約は複数のモデルが書きます。弱いものが強いものの陰に隠れないよう、別々に採点します。",
    empty: "どの要約にも書き手を記録しています。判定が出ると、書き手ごとの的中率をここに示します。",
    writers: [
      { name: "free-primary", detail: "、要約 24 件、的中率 73%", percent: 73 },
      {
        name: "openrouter/example-lab/an-experimental-reasoning-model-480b-instruct:free",
        detail: "、要約 4 件、的中率はまだありません",
      },
    ],
  },
});
