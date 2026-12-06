/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import { DeskRow, type DeskRowProps } from "./DeskRow.tsx";

// Board 24's settings rows: a number with its unit and help, a select, a
// source group's switch and minimum interval, the output languages. Each
// language is a state: the names' lengths set where the row wraps.

const number: DeskRowProps = {
  id: "half-life",
  label: "Height halves every",
  unit: "hours",
  help: "When no new echoes arrive.",
  controls: [{ kind: "number", name: "halfLifeHours", value: 24, min: 1 }],
};

export default states(DeskRow, {
  default: number,
  select: {
    id: "interval",
    label: "Scan every",
    controls: [
      {
        kind: "select",
        name: "runIntervalMinutes",
        value: "60",
        options: [
          { value: "30", label: "30 minutes" },
          { value: "60", label: "60 minutes" },
          { value: "180", label: "3 hours" },
        ],
      },
    ],
  },
  group: {
    id: "group-hn",
    label: "Hacker News",
    unit: "minutes at least",
    controls: [
      { kind: "switch", name: "group:hn", checked: true },
      { kind: "number", name: "interval:hn", value: 60, min: 0 },
    ],
  },
  "group-off": {
    id: "group-x",
    label: "X key accounts, a very long group name that wraps on a phone",
    unit: "minutes at least",
    controls: [
      { kind: "switch", name: "group:x", checked: false },
      { kind: "number", name: "interval:x", value: 180, min: 0 },
    ],
  },
  languages: {
    id: "languages",
    label: "Site languages",
    fixed: "English, the reference",
    controls: [
      {
        kind: "checks",
        name: "languages",
        options: [
          { value: "zh", label: "中文", checked: true },
          { value: "ja", label: "日本語", checked: true },
        ],
      },
    ],
  },
  counter: {
    id: "set-umami",
    label: "Umami",
    unit: "No cookies",
    help: "Open source; can be self-hosted.",
    controls: [
      {
        kind: "text",
        name: "umamiWebsiteId",
        value: "b7e1c3d2-4a5f-4b6c-8d7e-9f0a1b2c9c42",
        label: "Website ID",
      },
      { kind: "switch", name: "umamiEnabled", checked: true, text: "On" },
    ],
  },
  invalid: {
    ...number,
    help: "At least 1.",
    controls: [{ kind: "number", name: "halfLifeHours", value: 0, min: 1, invalid: true }],
  },
  zh: { ...number, label: "浪高减半的时间", unit: "小时", help: "在没有新回波的情况下。" },
  ja: {
    ...number,
    label: "高さが半分になる時間",
    unit: "時間",
    help: "新しいエコーが届かない場合。",
  },
});
