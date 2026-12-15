/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import { DeskField, type DeskFieldProps } from "./DeskField.tsx";

// Board 24's fields: the Topics tab's search, the Corrections tab's summary,
// action and note (and the Verdicts tab's reason, before ADR 0033). Each control is a state; the
// note is also drawn in Chinese and Japanese, whose lines break differently.

const note: DeskFieldProps = {
  id: "note",
  label: "Note, shown publicly on the topic page",
  control: {
    kind: "textarea",
    name: "note",
    value: "The outage report count now reads “more than 500”. Version 1 said 5,000.",
  },
};

export default states(DeskField, {
  default: note,
  search: { id: "find", label: "Find a topic", control: { kind: "search", name: "q" } },
  secret: { id: "key", label: "API key", control: { kind: "secret", name: "key" } },
  select: {
    id: "summary",
    label: "Summary",
    control: {
      kind: "select",
      name: "summary",
      value: "s1",
      options: [
        { value: "s1", label: "Six US banks go offline on the same afternoon, version 1" },
        { value: "s2", label: "Chipmaker board ousts its founder CEO, version 2" },
      ],
    },
  },
  choice: {
    id: "action",
    label: "Action",
    control: {
      kind: "choice",
      name: "action",
      value: "correct",
      options: [
        { value: "correct", label: "Correct: add a note under the summary" },
        { value: "withdraw", label: "Retract: stop showing the summary" },
      ],
    },
  },
  checks: {
    id: "echoes",
    label: "Echoes to split out",
    control: {
      kind: "checks",
      name: "echo",
      options: [
        { value: "e1", label: "Board moves to oust its founder · Hacker News", checked: true },
        { value: "e2", label: "創業者CEOを解任 · はてなブックマーク", lang: "ja" },
      ],
    },
  },
  invalid: {
    ...note,
    invalid: true,
    help: "Write the note readers will see.",
    control: { kind: "textarea", name: "note" },
  },
  zh: {
    id: "note",
    label: "说明，公开显示在话题页上",
    control: {
      kind: "textarea",
      name: "note",
      value: "故障报告数现为「超过 500」，第 1 版写的是 5,000。",
    },
  },
  ja: {
    id: "note",
    label: "注記（トピックページに公開されます）",
    control: {
      kind: "textarea",
      name: "note",
      value: "障害報告の件数は「500 件以上」です。第 1 版では 5,000 件としていました。",
    },
  },
});
