/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import { VerdictSteps } from "./VerdictSteps.tsx";

const en = [
  "On the due date, code fetches outside evidence: independent reporting from news search and the attention curve. Echoes we collected ourselves do not count.",
  "A model compares the evidence with the locked test and proposes hit, partial, miss, or undecided when the evidence is thin.",
  "A person confirms or overrules each one, and writes down why when overruling. Until then it shows as under review.",
  "Retracting a summary does not remove its test. The record cannot be improved by deleting things.",
];

// Board 06's text; long text and each language set the wrapping (ADR 0020, section 12).
export default states(VerdictSteps, {
  default: {
    name: "How a verdict is made",
    art: "A rubber stamp beside an ink pad",
    steps: en,
  },
  long: {
    name: "How a verdict is made, confirmed and, when a person sees it differently, revised",
    art: "A rubber stamp beside an ink pad",
    steps: en.map((s) => `${s} ${s}`),
  },
  zh: {
    name: "结论是怎么来的",
    art: "印台旁的一枚橡皮图章",
    steps: [
      "到期那天，代码去取外部证据：新闻搜索里的独立报道，以及关注度曲线。我们自己收集的回波不算数。",
      "模型把证据和锁定的复核标准对照，提出命中、部分命中、未命中；证据太少时提出无法判定。",
      "每条结论都由人确认或推翻，推翻时写明原因。在那之前显示为复核中。",
      "撤回摘要不会删掉它的复核标准。战绩不能靠删东西变好看。",
    ],
  },
  ja: {
    name: "判定ができるまで",
    art: "スタンプ台の横に置かれたゴム印",
    steps: [
      "期限の日に、コードが外部の証拠を集めます。ニュース検索で見つかった独立した報道と、注目度の推移です。自分たちで集めたエコーは数えません。",
      "モデルが証拠を固定された基準と照らし合わせ、的中、部分的中、外れを提案します。証拠が乏しければ判定不能とします。",
      "どの判定も人が確定するか覆し、覆すときは理由を書き残します。それまでは検証中と表示します。",
      "要約を取り下げても、その検証は消えません。何かを消して記録をよく見せることはできません。",
    ],
  },
});
