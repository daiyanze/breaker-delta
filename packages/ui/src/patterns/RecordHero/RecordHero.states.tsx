/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import { RecordHero } from "./RecordHero.tsx";

const title = "Were we right?";
const note =
  "When we call something a wave, we lock one test that can fail. 14 days later we check it against outside reporting, and a person confirms the verdict. Misses stay on the record.";
const none = "No verdicts yet.";

// Board 07 with verdicts, board 06 before any; long text and each language
// set where the two parts wrap (ADR 0020, section 12).
export default states(RecordHero, {
  default: {
    title,
    note,
    none,
    score: { value: "71%", label: "of 28 confirmed verdicts held up" },
    detail:
      "17 hits, 6 partial, 5 misses. A partial counts as half. 3 undecided verdicts are left out of the rate.",
  },
  none: {
    title,
    note,
    none,
    detail:
      "41 waves are registered. The first test comes due on Nov 26, in 7 days. Until one is confirmed there is no hit rate to show.",
  },
  long: {
    title: "Were we right about every wave we ever called?",
    note: `${note} ${note}`,
    none,
    score: { value: "100%", label: "of 12,345 confirmed verdicts held up" },
    detail:
      "12,345 hits, 6,789 partial, 1,234 misses. A partial counts as half. 567 undecided verdicts are left out of the rate, since the evidence was too thin to say either way.",
  },
  zh: {
    title: "我们说对了吗？",
    note: "每认定一个浪，我们就锁定一条可能落空的复核标准。14 天后对照外部报道检验，由人确认结论。没说中的也留在战绩里。",
    none: "还没有结论。",
    score: { value: "71%", label: "28 条已确认结论的命中率" },
    detail:
      "命中 17 条，部分命中 6 条，未命中 5 条。部分命中按一半计。3 条无法判定的结论不计入命中率。",
  },
  ja: {
    title: "当たったか？",
    note: "波と呼ぶたびに、外れることもありうる検証の基準を 1 つ固定します。14 日後に外部の報道と照らし合わせ、人が判定を確定します。外れも記録に残ります。",
    none: "判定はまだありません。",
    detail:
      "登録された波は 41 件です。最初の検証の期限は11月26日、あと 7 日です。判定が 1 つ確定するまで、的中率は表示しません。",
  },
});
