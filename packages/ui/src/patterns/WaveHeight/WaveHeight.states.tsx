/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import { WaveHeight } from "./WaveHeight.tsx";

// Board 09's text, with the half-life at the settings' default (24 hours),
// and the site's Chinese and Japanese for it. A part's name sets the
// rows' layout and the time labels the chart's, so long text and each
// language are states (ADR 0020, section 12).
export default states(WaveHeight, {
  default: {
    id: "height",
    anchor: "height",
    name: "How tall is a wave?",
    note: "The number beside every headline. It has no unit. It only means something next to the other waves.",
    parts: [
      { name: "Echoes", text: "How many separate items mention the story." },
      { name: "Sources", text: "How many independent sources they come from." },
      {
        name: "Attention",
        text: "Points, stars and replies on those items, where the source reports them.",
      },
      { name: "Freshness", text: "With nothing new, the height halves every 24 hours." },
    ],
    chart: {
      label:
        "A curve that halves every 24 hours: 200, then 100 after 24 hours, then 50 after 48 hours",
      first: "24 hours",
      second: "48 hours",
    },
    caption:
      "A story stays on the front page only while people keep talking about it. After 7 quiet days it leaves; its page stays.",
  },
  long: {
    id: "height",
    name: "How tall is a wave, and why does it fall?",
    parts: [
      {
        name: "Internationalisation",
        text: "A part whose name is wider than its column, and whose sentence runs on long enough to wrap over several lines in the column beside it.",
      },
      { name: "Freshness", text: "Short." },
    ],
    chart: { label: "A curve that halves", first: "120 hours", second: "240 hours" },
    caption:
      "A long line under the chart, https://example.com/a-very-long-path-without-a-single-space-in-it.",
  },
  zh: {
    id: "height",
    anchor: "height",
    name: "浪有多高？",
    note: "每个标题旁边的那个数。它没有单位，只有放在其他浪旁边才有意义。",
    parts: [
      { name: "回波", text: "有多少条不同的条目提到这件事。" },
      { name: "来源", text: "它们来自多少个独立来源。" },
      { name: "关注", text: "这些条目上的点数、星标和回复，只算来源公开的。" },
      { name: "新鲜度", text: "没有新动静时，浪高每 24 小时减半。" },
    ],
    chart: {
      label: "一条每 24 小时减半的曲线：200，24 小时后 100，48 小时后 50",
      first: "24 小时",
      second: "48 小时",
    },
    caption: "只有人们还在谈论，一件事才留在头版。安静 7 天后它会离开，它的页面还在。",
  },
  ja: {
    id: "height",
    anchor: "height",
    name: "波の高さとは？",
    note: "見出しの横にある数字です。単位はありません。ほかの波と並べたときにだけ意味を持ちます。",
    parts: [
      { name: "エコー", text: "その話に触れている項目がいくつあるか。" },
      { name: "ソース", text: "それらがいくつの独立したソースから来ているか。" },
      {
        name: "注目",
        text: "それらの項目のポイント、スター、返信。ソースが公開している場合に限ります。",
      },
      { name: "鮮度", text: "新しい動きがなければ、高さは 24 時間ごとに半分になります。" },
    ],
    chart: {
      label: "24 時間ごとに半分になる曲線：200、24 時間後に 100、48 時間後に 50",
      first: "24 時間",
      second: "48 時間",
    },
    caption:
      "話題になっているあいだだけ、一面に残ります。静かな日が 7 日続くと一面から外れ、ページは残ります。",
  },
});
