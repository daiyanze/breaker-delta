/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import NextEdition, { type NextEditionProps } from "./NextEdition.island.tsx";

// The catalog's clock is fixed (`now`), so a state always counts the same.

const at = "2026-11-19T15:00:00+09:00";
const en: NextEditionProps = {
  name: "Next edition:",
  at,
  time: "15:00",
  inMinutes: "in {minutes} min",
  inHours: "in {hours} h",
  inHoursMinutes: "in {hours} h {minutes} min",
  due: "due now",
  now: "2026-11-19T14:29:00+09:00",
};

export default states(NextEdition, {
  default: en,
  // A long interval: the longest words the label holds.
  hours: { ...en, now: "2026-11-18T15:01:00+09:00" },
  due: { ...en, now: at },
  zh: {
    ...en,
    name: "下一版：",
    inMinutes: "{minutes} 分钟后",
    inHours: "{hours} 小时后",
    inHoursMinutes: "{hours} 小时 {minutes} 分后",
    due: "已到时间",
    now: "2026-11-18T15:01:00+09:00",
  },
  ja: {
    ...en,
    name: "次の版：",
    inMinutes: "あと {minutes} 分",
    inHours: "あと {hours} 時間",
    inHoursMinutes: "あと {hours} 時間 {minutes} 分",
    due: "時間です",
    now: "2026-11-18T15:01:00+09:00",
  },
});
