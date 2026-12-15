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
    ],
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
    ],
  },
  zh: {
    steps: [
      { title: "回波", text: "一个来源报道了一件事，这是一条回波。" },
      { title: "浪", text: "第二个独立来源跟进，它就成了浪，并得到一个浪高。" },
    ],
  },
  ja: {
    steps: [
      { title: "エコー", text: "あるソースが何かを報じる。これがエコーです。" },
      { title: "波", text: "独立した2つ目のソースが取り上げると波になり、高さが付きます。" },
    ],
  },
});
