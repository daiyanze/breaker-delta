/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import marksStates from "../VerdictMarks/VerdictMarks.states.tsx";
import type { VerdictMarksProps } from "../VerdictMarks/VerdictMarks.tsx";
import { WaveField } from "./WaveField.tsx";

function marks(name: string): VerdictMarksProps {
  const props = marksStates.states[name];
  if (props === undefined) throw new Error(`VerdictMarks has no state "${name}"`);
  return props;
}

const en = {
  id: "waves",
  name: "Every wave so far",
  note: "41 registered, oldest first. One mark each.",
  empty: "No waves yet. Each one gets a mark here when it forms.",
};

// Board 07's marks, board 06's (every one empty) and none at all; long text
// and each language set the name's column (ADR 0020, section 12).
export default states(WaveField, {
  default: { ...en, field: marks("default") },
  waiting: { ...en, field: marks("none") },
  empty: {
    id: en.id,
    name: en.name,
    empty: en.empty,
    field: { ...marks("none"), marks: [] },
  },
  long: {
    ...en,
    name: "Every wave we have registered since the first scan",
    note: "41 registered, oldest first, one mark each, with every verdict as it stands after its last revision.",
    field: marks("long"),
  },
  zh: {
    id: "waves",
    name: "至今的每一个浪",
    note: "共登记 41 个，从早到晚排列，每个浪一个标记。",
    empty: "还没有浪。每个浪成形时会在这里得到一个标记。",
    field: marks("zh"),
  },
  ja: {
    id: "waves",
    name: "これまでのすべての波",
    note: "登録 41 件、古い順。波ごとに印を 1 つ。",
    empty: "まだ波はありません。波になるたび、ここに印が付きます。",
    field: marks("ja"),
  },
});
