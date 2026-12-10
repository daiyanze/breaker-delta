/** @jsxImportSource preact */

import { states } from "../../runtime/index.ts";
import { WaveSteps } from "./WaveSteps.tsx";

// Text from the landing strings (`apps/landing/src/core/strings/`).
export default states(WaveSteps, {
  default: {
    steps: [
      { title: "Echo", text: "One source reports something. That is an echo." },
      {
        title: "Wave",
        text: "A second independent source picks it up. Now it is a wave, and its height is scored.",
      },
      {
        title: "Verdict",
        text: "Fourteen days later we check the call and publish the result, hit or miss.",
      },
    ],
    held: "Held up",
    missed: "Missed",
  },
  long: {
    steps: [
      {
        title: "Echo from a single independent source",
        text: "One source reports something. That is an echo. One source reports something. That is an echo.",
      },
      {
        title: "Wave",
        text: "A second independent source picks it up. Now it is a wave, and its height is scored.",
      },
      {
        title: "Verdict",
        text: "Fourteen days later we check the call and publish the result, hit or miss.",
      },
    ],
    held: "Held up after review",
    missed: "Missed entirely",
  },
  zh: {
    steps: [
      { title: "回波", text: "一个来源报道了一件事，这是一条回波。" },
      { title: "浪", text: "第二个独立来源跟进，它就成了浪，并得到一个浪高。" },
      { title: "结论", text: "十四天后我们复核这次判断，命中还是落空都公开。" },
    ],
    held: "命中",
    missed: "落空",
  },
  ja: {
    steps: [
      { title: "エコー", text: "あるソースが何かを報じる。これがエコーです。" },
      { title: "波", text: "独立した2つ目のソースが取り上げると波になり、高さが付きます。" },
      { title: "判定", text: "14日後にその判断を検証し、当たりも外れも公開します。" },
    ],
    held: "的中",
    missed: "外れ",
  },
});
